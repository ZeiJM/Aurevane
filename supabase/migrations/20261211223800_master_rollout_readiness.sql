begin;

-- Check the installed entry points and their execution policy without invoking gameplay commands.
create function public.read_master_rollout_readiness_v1(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  readiness jsonb;
begin
  perform app_private.assert_game_owner_v1(p_user_id);

  with interfaces(feature, signature) as (
    values
      ('ranked', 'public.update_ranked_duel_queue_v1(uuid,uuid,text,uuid)'),
      ('ranked', 'public.read_ranked_duel_ladder_v1(uuid,uuid,boolean)'),
      ('workshop', 'public.read_character_workshop_v1(uuid,uuid)'),
      ('workshop', 'public.craft_character_workshop_recipe_v1(uuid,uuid,uuid,text,integer,text,bigint)'),
      ('professions', 'public.read_character_professions_v1(uuid,uuid)'),
      ('professions', 'public.choose_character_profession_v1(uuid,uuid,uuid,text,uuid,integer,boolean)'),
      ('guilds', 'public.guild_state_v1(uuid,uuid)'),
      ('guilds', 'public.guild_command_v1(uuid,uuid,text,uuid,uuid,text)'),
      ('nations', 'public.read_nations_v1(uuid,uuid)'),
      ('nations', 'public.commit_nation_allegiance_v1(uuid,uuid,integer,text,text,integer)'),
      ('nations', 'public.publish_nation_campaign_v1(uuid,uuid,uuid,integer)'),
      ('parties', 'public.read_party_v1(uuid,uuid)'),
      ('parties', 'public.update_party_v1(uuid,uuid,text,uuid,uuid,text,uuid,boolean)'),
      ('surveys', 'public.update_party_survey_v1(uuid,uuid,text,uuid,integer,jsonb)'),
      ('vowbond', 'public.vowbond_state_v1(uuid,uuid)'),
      ('vowbond', 'public.vowbond_command_v1(uuid,uuid,text,uuid,boolean)')
  ), installed as (
    select feature, to_regprocedure(signature)::oid as function_id from interfaces
  ), feature_status as (
    select feature,
      case when bool_or(function_id is null) then 'missing'
        when bool_or(
          not has_function_privilege('service_role', function_id, 'EXECUTE')
          or has_function_privilege('anon', function_id, 'EXECUTE')
          or has_function_privilege('authenticated', function_id, 'EXECUTE')
        ) then 'permission-mismatch'
        else 'installed' end as status
    from installed
    group by feature
  )
  select jsonb_object_agg(feature, status) into readiness from feature_status;
  return readiness;
end; $$;

revoke all on function public.read_master_rollout_readiness_v1(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.read_master_rollout_readiness_v1(uuid) to service_role;

commit;
