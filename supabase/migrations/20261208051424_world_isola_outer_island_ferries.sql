begin;

-- Append the surveyed outer-island berths to the existing service registry.
-- The established directions, schedule offsets, privileges, and tickets stay valid.
insert into app_private.world_isola_ferry_services (
  service_id, origin_sector, origin_x, origin_y,
  destination_sector, destination_x, destination_y, offset_ms
) values
  ('gildtide-to-morrow', 'atlas:4:15', 6, 8, 'atlas:120:7', 12, 0, 300000),
  ('gildtide-to-kestrel', 'atlas:4:15', 6, 8, 'atlas:16:7', 12, 0, 120000),
  ('gildtide-to-copperwake', 'atlas:4:15', 6, 8, 'atlas:11:16', 0, 8, 540000),
  ('umbral-to-lanternward', 'atlas:93:47', 5, 4, 'atlas:112:44', 4, 2, 360000);

commit;
