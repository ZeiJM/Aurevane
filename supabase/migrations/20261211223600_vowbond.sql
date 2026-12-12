begin;

create table app_private.vowbonds (
  id uuid primary key default gen_random_uuid(),
  proposer_character_id uuid references public.characters(id) on delete set null,
  recipient_character_id uuid references public.characters(id) on delete set null,
  status text not null check (status in ('pending', 'active', 'declined', 'withdrawn', 'expired', 'dissolved')),
  proposer_visible boolean not null default false,
  recipient_visible boolean not null default false,
  proposed_at timestamptz not null,
  expires_at timestamptz not null,
  formed_at timestamptz,
  closed_at timestamptz,
  check (proposer_character_id <> recipient_character_id),
  check (expires_at > proposed_at),
  check (status not in ('pending', 'active') or (proposer_character_id is not null and recipient_character_id is not null)),
  check ((status in ('active', 'dissolved')) = (formed_at is not null)),
  check ((status not in ('pending', 'active')) = (closed_at is not null))
);
create unique index vowbond_outgoing_pending_idx on app_private.vowbonds(proposer_character_id) where status = 'pending';
create unique index vowbond_pair_pending_idx on app_private.vowbonds (
  least(proposer_character_id, recipient_character_id), greatest(proposer_character_id, recipient_character_id)
) where status = 'pending';
create index vowbond_recipient_idx on app_private.vowbonds(recipient_character_id, proposed_at desc);
create index vowbond_proposer_idx on app_private.vowbonds(proposer_character_id, proposed_at desc);

create table app_private.vowbond_partners (
  character_id uuid primary key references public.characters(id) on delete cascade,
  bond_id uuid not null references app_private.vowbonds(id)
);
create index vowbond_partner_bond_idx on app_private.vowbond_partners (bond_id);

create table app_private.vowbond_events (
  id bigint generated always as identity primary key,
  bond_id uuid not null references app_private.vowbonds(id),
  actor_character_id uuid references public.characters(id) on delete set null,
  event text not null check (event in ('proposed', 'accepted', 'declined', 'withdrawn', 'dissolved', 'visibility', 'blocked', 'character_deleted')),
  profile_visible boolean,
  recorded_at timestamptz not null default clock_timestamp()
);
create index vowbond_event_bond_idx on app_private.vowbond_events(bond_id, id);

alter table app_private.vowbonds enable row level security;
alter table app_private.vowbond_partners enable row level security;
alter table app_private.vowbond_events enable row level security;
revoke all on app_private.vowbonds, app_private.vowbond_partners, app_private.vowbond_events
  from public, anon, authenticated, service_role;

create function app_private.vowbond_playable_v1(p_character_id uuid)
returns boolean language sql stable set search_path = pg_catalog as $$
  select exists (
    select 1 from public.characters c join auth.users u on u.id = c.user_id
    where c.id = p_character_id
      and (u.banned_until is null or u.banned_until <= statement_timestamp())
      and not exists (select 1 from app_private.character_deletion_requests d where d.character_id = c.id)
  )
$$;

create function app_private.vowbond_proposal_allowed_v1(p_proposer uuid, p_recipient uuid)
returns boolean language sql stable set search_path = pg_catalog as $$
  select app_private.vowbond_playable_v1(p_proposer)
    and app_private.vowbond_playable_v1(p_recipient)
    and (select user_id from public.characters where id = p_proposer) <>
        (select user_id from public.characters where id = p_recipient)
    and app_private.chat_are_friends_v1(p_proposer, p_recipient)
    and not app_private.chat_is_blocked_v1(p_proposer, p_recipient)
    and coalesce((select group_invite_privacy from app_private.chat_settings where character_id = p_recipient), 'friends') <> 'nobody'
    and not exists (select 1 from app_private.vowbond_partners where character_id in (p_proposer, p_recipient))
$$;

create function app_private.vowbond_assert_actor_v1(p_user_id uuid, p_character_id uuid)
returns void language plpgsql stable set search_path = pg_catalog as $$
begin
  if not app_private.vowbond_playable_v1(p_character_id) or not exists (
    select 1 from public.characters where id = p_character_id and user_id = p_user_id
  ) then
    raise exception 'VOWBOND_FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;

create function app_private.vowbond_on_block_v1()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform 1 from public.characters
    where id in (new.blocker_character_id, new.blocked_character_id) order by id for key share;
  with changed as (
    update app_private.vowbonds b set
      status = case when b.status = 'pending' then 'withdrawn' else b.status end,
      closed_at = case when b.status = 'pending' then clock_timestamp() else b.closed_at end,
      proposer_visible = false, recipient_visible = false
    where b.status in ('pending', 'active')
      and least(b.proposer_character_id, b.recipient_character_id) = least(new.blocker_character_id, new.blocked_character_id)
      and greatest(b.proposer_character_id, b.recipient_character_id) = greatest(new.blocker_character_id, new.blocked_character_id)
    returning b.id
  )
  insert into app_private.vowbond_events (bond_id, actor_character_id, event)
    select id, new.blocker_character_id, 'blocked' from changed;
  return new;
end;
$$;
create trigger vowbond_on_block after insert on app_private.chat_blocks
for each row execute function app_private.vowbond_on_block_v1();

create function app_private.vowbond_on_character_deleted_v1()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  new.status := case when old.status = 'active' then 'dissolved' else 'withdrawn' end;
  new.closed_at := clock_timestamp();
  new.proposer_visible := false;
  new.recipient_visible := false;
  delete from app_private.vowbond_partners where bond_id = old.id;
  insert into app_private.vowbond_events (bond_id, event) values (old.id, 'character_deleted');
  return new;
end;
$$;
create trigger vowbond_on_character_deleted
before update of proposer_character_id, recipient_character_id on app_private.vowbonds
for each row when (old.status in ('pending', 'active') and
  (new.proposer_character_id is null or new.recipient_character_id is null))
execute function app_private.vowbond_on_character_deleted_v1();

create function public.vowbond_state_v1(p_user_id uuid, p_character_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_bond app_private.vowbonds;
  v_other uuid;
  v_is_proposer boolean;
  v_shared_allowed boolean;
  v_active jsonb;
  v_proposals jsonb := '[]'::jsonb;
  v_friends jsonb := '[]'::jsonb;
begin
  perform app_private.vowbond_assert_actor_v1(p_user_id, p_character_id);
  select b.* into v_bond
  from app_private.vowbond_partners m join app_private.vowbonds b on b.id = m.bond_id
  where m.character_id = p_character_id and b.status = 'active';
  if found then
    v_is_proposer := v_bond.proposer_character_id = p_character_id;
    v_other := case when v_is_proposer then v_bond.recipient_character_id else v_bond.proposer_character_id end;
    v_shared_allowed := app_private.vowbond_playable_v1(v_other)
      and not app_private.chat_is_blocked_v1(p_character_id, v_other);
    select jsonb_build_object(
      'id', v_bond.id, 'formedAt', v_bond.formed_at,
      'partner', case when v_shared_allowed then c.name end,
      'showOnProfile', case when v_is_proposer then v_bond.proposer_visible else v_bond.recipient_visible end,
      'profileVisible', v_shared_allowed and v_bond.proposer_visible and v_bond.recipient_visible,
      'hearthCharacterId', case when v_shared_allowed and app_private.chat_can_access_v1(
        p_character_id, 'dm:' || least(p_character_id, v_other) || ':' || greatest(p_character_id, v_other), true
      ) then v_other end
    ) into v_active from public.characters c where c.id = v_other;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', c.name, 'expiresAt', b.expires_at, 'incoming', b.recipient_character_id = p_character_id
    ) order by b.proposed_at desc), '[]'::jsonb) into v_proposals
    from app_private.vowbonds b join public.characters c on c.id = case when b.proposer_character_id = p_character_id
      then b.recipient_character_id else b.proposer_character_id end
    where p_character_id in (b.proposer_character_id, b.recipient_character_id)
      and b.status = 'pending' and b.expires_at > statement_timestamp()
      and (b.proposer_character_id = p_character_id
        or app_private.vowbond_proposal_allowed_v1(b.proposer_character_id, b.recipient_character_id));

    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name, c.id), '[]'::jsonb)
      into v_friends
    from app_private.chat_friendships f join public.characters c
      on c.id = case when f.character_low = p_character_id then f.character_high else f.character_low end
    where p_character_id in (f.character_low, f.character_high) and f.status = 'accepted'
      and c.user_id <> p_user_id
      and not app_private.chat_is_blocked_v1(p_character_id, c.id);
  end if;
  return jsonb_build_object('bond', v_active, 'proposals', v_proposals, 'friends', v_friends);
end;
$$;

create function public.vowbond_command_v1(
  p_user_id uuid, p_character_id uuid, p_action text, p_subject_id uuid, p_visible boolean default null
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_bond app_private.vowbonds;
  v_other uuid;
  v_now timestamptz;
  v_event text;
begin
  perform app_private.vowbond_assert_actor_v1(p_user_id, p_character_id);
  if p_action in ('propose', 'accept', 'visibility') and p_visible is null then
    raise exception 'VOWBOND_INVALID' using errcode = '22023';
  end if;

  if p_action = 'propose' then
    v_other := p_subject_id;
  elsif p_action in ('accept', 'decline', 'withdraw', 'dissolve', 'visibility') then
    select * into v_bond from app_private.vowbonds where id = p_subject_id;
    if not found or (p_character_id is distinct from v_bond.proposer_character_id
      and p_character_id is distinct from v_bond.recipient_character_id) then
      raise exception 'VOWBOND_GONE' using errcode = 'P0002';
    end if;
    v_other := case when p_character_id = v_bond.proposer_character_id
      then v_bond.recipient_character_id else v_bond.proposer_character_id end;
  else
    raise exception 'VOWBOND_INVALID' using errcode = '22023';
  end if;

  if v_other is null or v_other = p_character_id then
    raise exception 'VOWBOND_GONE' using errcode = 'P0002';
  end if;
  perform app_private.chat_lock_pair_v1(p_character_id, v_other);
  -- Deletion can change either participant: take the character locks before the bond row.
  perform 1 from public.characters where id in (p_character_id, v_other) order by id for key share;
  perform app_private.vowbond_assert_actor_v1(p_user_id, p_character_id);
  v_now := clock_timestamp();

  if p_action = 'propose' then
    if not coalesce(app_private.vowbond_proposal_allowed_v1(p_character_id, v_other), false) then
      raise exception 'VOWBOND_UNAVAILABLE' using errcode = '42501';
    end if;
    with expired as materialized (
      select id from app_private.vowbonds
      where status = 'pending' and expires_at <= v_now and (
        proposer_character_id = p_character_id
        or (proposer_character_id = v_other and recipient_character_id = p_character_id)
      ) order by id for update
    )
    update app_private.vowbonds b set status = 'expired', closed_at = v_now
      from expired where b.id = expired.id;
    if exists (select 1 from app_private.vowbonds where proposer_character_id = p_character_id and status = 'pending')
      or exists (select 1 from app_private.vowbonds
        where proposer_character_id = v_other and recipient_character_id = p_character_id and status = 'pending') then
      raise exception 'VOWBOND_PROPOSAL_EXISTS' using errcode = '23505';
    end if;
    if exists (select 1 from app_private.vowbonds
      where proposer_character_id = p_character_id and recipient_character_id = v_other
        and proposed_at > v_now - interval '1 day') then
      raise exception 'VOWBOND_PROPOSAL_LIMIT' using errcode = '54000';
    end if;
    insert into app_private.vowbonds (
      proposer_character_id, recipient_character_id, status, proposer_visible, proposed_at, expires_at
    ) values (
      p_character_id, v_other, 'pending', p_visible, v_now, v_now + interval '7 days'
    ) returning * into v_bond;
    v_event := 'proposed';
  else
    select * into v_bond from app_private.vowbonds where id = p_subject_id for update;
    if not found or (p_action in ('accept', 'decline', 'withdraw')
      and (v_bond.status <> 'pending' or v_bond.expires_at <= v_now))
      or (p_action in ('visibility', 'dissolve') and v_bond.status <> 'active') then
      raise exception 'VOWBOND_GONE' using errcode = 'P0002';
    end if;
    if (p_action in ('accept', 'decline') and p_character_id <> v_bond.recipient_character_id)
      or (p_action = 'withdraw' and p_character_id <> v_bond.proposer_character_id) then
      raise exception 'VOWBOND_FORBIDDEN' using errcode = '42501';
    end if;

    if p_action = 'accept' then
      if not coalesce(app_private.vowbond_proposal_allowed_v1(v_other, p_character_id), false) then
        raise exception 'VOWBOND_GONE' using errcode = 'P0002';
      end if;
      insert into app_private.vowbond_partners (character_id, bond_id)
        values (least(p_character_id, v_other), v_bond.id), (greatest(p_character_id, v_other), v_bond.id);
      update app_private.vowbonds set status = 'active', formed_at = v_now, recipient_visible = p_visible where id = v_bond.id;
      with obsolete as materialized (
        select id from app_private.vowbonds where id <> v_bond.id and status = 'pending'
          and (proposer_character_id in (p_character_id, v_other) or recipient_character_id in (p_character_id, v_other))
          order by id for update
      )
      update app_private.vowbonds b set status = 'withdrawn', closed_at = v_now from obsolete where b.id = obsolete.id;
      v_event := 'accepted';
    elsif p_action = 'decline' or p_action = 'withdraw' then
      v_event := case when p_action = 'decline' then 'declined' else 'withdrawn' end;
      update app_private.vowbonds set status = v_event, closed_at = v_now where id = v_bond.id;
    elsif p_action = 'dissolve' then
      delete from app_private.vowbond_partners where bond_id = v_bond.id;
      update app_private.vowbonds set status = 'dissolved', closed_at = v_now,
        proposer_visible = false, recipient_visible = false where id = v_bond.id;
      v_event := 'dissolved';
    else
      if p_visible and (app_private.chat_is_blocked_v1(p_character_id, v_other)
        or not app_private.vowbond_playable_v1(v_other)) then
        raise exception 'VOWBOND_UNAVAILABLE' using errcode = '42501';
      end if;
      update app_private.vowbonds set
        proposer_visible = case when p_character_id = proposer_character_id then p_visible else proposer_visible end,
        recipient_visible = case when p_character_id = recipient_character_id then p_visible else recipient_visible end
      where id = v_bond.id;
      v_event := 'visibility';
    end if;
  end if;

  insert into app_private.vowbond_events (bond_id, actor_character_id, event, profile_visible)
    values (v_bond.id, p_character_id, v_event,
      case when v_event in ('proposed', 'accepted', 'visibility') then p_visible end);
  return public.vowbond_state_v1(p_user_id, p_character_id);
end;
$$;

create function public.vowbond_profile_link_v1(p_user_id uuid, p_viewer_id uuid, p_subject_id uuid)
returns text language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  perform app_private.vowbond_assert_actor_v1(p_user_id, p_viewer_id);
  return (
    select c.name
    from app_private.vowbond_partners m join app_private.vowbonds b on b.id = m.bond_id
    join public.characters c on c.id = case when b.proposer_character_id = p_subject_id
      then b.recipient_character_id else b.proposer_character_id end
    where m.character_id = p_subject_id and b.status = 'active' and b.proposer_visible and b.recipient_visible
      and app_private.vowbond_playable_v1(p_subject_id) and app_private.vowbond_playable_v1(c.id)
      and not app_private.chat_is_blocked_v1(p_subject_id, c.id)
      and not app_private.chat_is_blocked_v1(p_viewer_id, p_subject_id)
      and not app_private.chat_is_blocked_v1(p_viewer_id, c.id)
  );
end;
$$;

revoke all on function app_private.vowbond_playable_v1(uuid),
  app_private.vowbond_proposal_allowed_v1(uuid, uuid), app_private.vowbond_assert_actor_v1(uuid, uuid),
  app_private.vowbond_on_block_v1(), app_private.vowbond_on_character_deleted_v1()
  from public, anon, authenticated, service_role;
revoke all on function public.vowbond_profile_link_v1(uuid, uuid, uuid), public.vowbond_state_v1(uuid, uuid),
  public.vowbond_command_v1(uuid, uuid, text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.vowbond_profile_link_v1(uuid, uuid, uuid), public.vowbond_state_v1(uuid, uuid),
  public.vowbond_command_v1(uuid, uuid, text, uuid, boolean) to service_role;

commit;
