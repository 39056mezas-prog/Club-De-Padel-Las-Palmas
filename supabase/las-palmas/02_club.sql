-- The club itself. Skip this file when you are moving existing data with import_json().
-- Hours as the club published them on its own page in December 2026. TODO(club): confirm them and the slot grid.
with c as (
  insert into las_palmas.clubs (name, city) values ('Las Palmas Club de Pádel', 'Ensenada') returning id
), courts as (
  insert into las_palmas.club_courts (club_id, number, name, singles, walk_order)
  select c.id, v.* from c, (values
    (1, 'Chevrolet', false, 1), (2, null, false, 2), (3, null, false, 3),
    (4, null, false, 5), (5, null, false, 6), (6, null, false, 7),
    (7, null, false, 4), (8, null, false, 8), (9, '1v1', true, 9)) v
), hours as (
  insert into las_palmas.club_hours (club_id, weekday, opens, closes)
  select c.id, wd, case when wd in (0, 6) then '08:00'::time else '06:00'::time end,
                   case when wd = 0 then '20:00'::time else '24:00'::time end
    from c, generate_series(0, 6) wd
)
insert into las_palmas.club_booking_settings (club_id, slot_starts)
select c.id, array['07:00','08:30','10:00','11:30','13:00','14:30','16:00','17:30','19:00','20:30']::time[] from c;
