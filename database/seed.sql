-- =====================================================================
-- CivicFix AI — DEMONSTRATION seed data
-- Every record here is SIMULATED and flagged with is_demo_data = true.
-- Departments and teams are fictional stand-ins; they are NOT official
-- municipal bodies and have no affiliation with any government authority.
-- Coordinates are approximate public locality centroids in Pune used only
-- for demonstration. Idempotent (upserts on natural keys).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Departments (simulated)
-- ---------------------------------------------------------------------
insert into public.departments (name, supported_categories, description, is_demo_data) values
  ('Road Maintenance',        array['road_damage', 'pedestrian_safety'],
   'Simulated department: potholes, road surface damage and carriageway repairs.', true),
  ('Solid Waste Management',  array['garbage_overflow'],
   'Simulated department: garbage collection, overflowing bins and illegal dumping.', true),
  ('Water Supply',            array['water_leakage'],
   'Simulated department: pipeline leaks, burst mains and water wastage.', true),
  ('Drainage Management',     array['drainage_blockage'],
   'Simulated department: blocked drains, sewage overflow and storm-water channels.', true),
  ('Electrical Maintenance',  array['broken_streetlight'],
   'Simulated department: streetlights, exposed wiring and public electrical fixtures.', true),
  ('Public Infrastructure',   array['public_infrastructure', 'pedestrian_safety', 'other'],
   'Simulated department: footpaths, railings, benches, bus shelters and other public assets.', true)
on conflict (name) do update
  set supported_categories = excluded.supported_categories,
      description = excluded.description,
      is_demo_data = true;

-- ---------------------------------------------------------------------
-- Teams (demonstration data)
-- ---------------------------------------------------------------------
with t (dept, team_name, service_area, skills, availability, description, lat, lng, radius) as (values
  ('Road Maintenance', 'Road Repair Unit A (Demo)', 'Kothrud / Karve Nagar / Warje',
     array['road_damage','pothole_patching','asphalt'], 'available',
     'Demo team for pothole patching and resurfacing in the west zone.', 18.5074, 73.8077, 7.0),
  ('Road Maintenance', 'Road Repair Unit B (Demo)', 'Shivajinagar / Deccan / Camp',
     array['road_damage','pothole_patching','pedestrian_safety'], 'available',
     'Demo team for central-zone road repairs.', 18.5308, 73.8475, 7.0),
  ('Road Maintenance', 'Road Repair Unit C (Demo)', 'Hadapsar / Kharadi / Viman Nagar',
     array['road_damage','asphalt'], 'busy',
     'Demo team for east-zone road repairs (currently marked busy).', 18.5089, 73.9260, 9.0),
  ('Solid Waste Management', 'Waste Collection Crew 1 (Demo)', 'Baner / Aundh / Pashan',
     array['garbage_overflow','bin_clearance'], 'available',
     'Demo crew for bin clearance and garbage pickup.', 18.5590, 73.7868, 8.0),
  ('Solid Waste Management', 'Waste Collection Crew 2 (Demo)', 'Koregaon Park / Kalyani Nagar',
     array['garbage_overflow','bin_clearance','dump_removal'], 'available',
     'Demo crew for east-central garbage pickup.', 18.5362, 73.8940, 8.0),
  ('Water Supply', 'Pipeline Response Team (Demo)', 'City-wide',
     array['water_leakage','pipeline_repair'], 'available',
     'Demo team for leak detection and pipeline repairs.', 18.5204, 73.8567, 15.0),
  ('Drainage Management', 'Drainage Clearing Squad (Demo)', 'City-wide',
     array['drainage_blockage','desilting','sewage'], 'available',
     'Demo squad for drain desilting and sewage overflow response.', 18.5204, 73.8567, 15.0),
  ('Electrical Maintenance', 'Streetlight Crew North (Demo)', 'Aundh / Baner / Hinjewadi',
     array['broken_streetlight','electrical'], 'available',
     'Demo crew for streetlight repairs in the north-west.', 18.5580, 73.8075, 10.0),
  ('Electrical Maintenance', 'Streetlight Crew South (Demo)', 'Swargate / Katraj / Bibwewadi',
     array['broken_streetlight','electrical'], 'offline',
     'Demo crew for the south zone (currently offline).', 18.5018, 73.8636, 10.0),
  ('Public Infrastructure', 'Civil Works Team (Demo)', 'City-wide',
     array['public_infrastructure','pedestrian_safety','footpath_repair','other'], 'available',
     'Demo team for footpaths, railings and public furniture.', 18.5204, 73.8567, 15.0)
)
insert into public.teams (department_id, team_name, service_area, skills, availability,
                          description, latitude, longitude, service_radius_km, is_demo_data)
select d.id, t.team_name, t.service_area, t.skills, t.availability, t.description,
       t.lat, t.lng, t.radius, true
from t join public.departments d on d.name = t.dept
on conflict (department_id, team_name) do update
  set service_area = excluded.service_area,
      skills = excluded.skills,
      availability = excluded.availability,
      description = excluded.description,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      service_radius_km = excluded.service_radius_km,
      is_demo_data = true;

-- ---------------------------------------------------------------------
-- Sample incidents (demonstration data, no citizen owner)
-- Fixed UUIDs keep the seed idempotent.
-- ---------------------------------------------------------------------
insert into public.incidents (id, citizen_id, title, description, category, latitude, longitude,
                              address, status, is_demo_data, created_at)
values
  ('00000000-0000-4000-8000-000000000001', null,
   '[DEMO] Deep pothole near Karve Road signal',
   'Large pothole about one metre wide in the left lane near the signal. Two-wheelers swerve suddenly to avoid it and it fills with water when it rains.',
   'road_damage', 18.50720, 73.80790, 'Karve Road, Kothrud, Pune (demo location)', 'submitted', true, now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000002', null,
   '[DEMO] Garbage bin overflowing outside market',
   'Community garbage bin has been overflowing for three days. Waste is spreading onto the road and there is a strong smell near the vegetable market.',
   'garbage_overflow', 18.55880, 73.78650, 'Baner Road, Baner, Pune (demo location)', 'submitted', true, now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000000003', null,
   '[DEMO] Water pipeline leaking on footpath',
   'Clean water continuously leaking from a pipeline joint on the footpath, creating a slippery puddle used by school children.',
   'water_leakage', 18.53090, 73.84720, 'FC Road, Shivajinagar, Pune (demo location)', 'submitted', true, now() - interval '5 days'),
  ('00000000-0000-4000-8000-000000000004', null,
   '[DEMO] Streetlights not working on lane',
   'Three consecutive streetlights are not working on this residential lane. The stretch is completely dark at night and feels unsafe for pedestrians.',
   'broken_streetlight', 18.55790, 73.80760, 'ITI Road, Aundh, Pune (demo location)', 'submitted', true, now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000005', null,
   '[DEMO] Drain blocked causing water logging',
   'Storm-water drain is blocked with plastic and silt. Water logging on the road after light rain, vehicles are stuck and the water is entering shops.',
   'drainage_blockage', 18.50870, 73.92580, 'Solapur Road, Hadapsar, Pune (demo location)', 'submitted', true, now() - interval '6 hours'),
  ('00000000-0000-4000-8000-000000000006', null,
   '[DEMO] Broken footpath slab near bus stop',
   'A footpath slab is broken and tilted near the bus stop, leaving an open gap. Elderly passengers have tripped here.',
   'pedestrian_safety', 18.53610, 73.89380, 'North Main Road, Koregaon Park, Pune (demo location)', 'submitted', true, now() - interval '8 days')
on conflict (id) do nothing;

insert into public.incident_updates (incident_id, actor_type, old_status, new_status, message, created_at)
select i.id, 'system', null, 'submitted', 'Demonstration complaint created by seed script (simulated data).', i.created_at
from public.incidents i
where i.is_demo_data
  and not exists (select 1 from public.incident_updates u where u.incident_id = i.id);
