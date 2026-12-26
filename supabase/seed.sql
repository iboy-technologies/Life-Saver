-- Seed initial supported countries (configurable by Admin)
insert into public.supported_countries (code, name, is_active, min_donor_age, allows_living_donation, allows_deceased_donation, notes)
values
  ('NG', 'Nigeria', true, 18, true, true, 'Hospital-verified living and deceased donation'),
  ('KE', 'Kenya', true, 18, true, true, 'Accredited transplant centers'),
  ('ZA', 'South Africa', true, 18, true, true, 'National & private hospital networks'),
  ('IN', 'India', true, 18, true, true, 'State & hospital-level registry verification'),
  ('PH', 'Philippines', true, 18, true, true, 'Hospital-verified organ matching'),
  ('MX', 'Mexico', true, 18, true, true, 'Hospital coordinator approval required'),
  ('BR', 'Brazil', true, 18, true, true, 'Regional transplant center coordination'),
  ('CO', 'Colombia', true, 18, true, true, 'Hospital-verified donor & recipient matching'),
  ('MY', 'Malaysia', true, 18, true, true, 'Pledge & hospital verification'),
  ('AE', 'United Arab Emirates', true, 18, true, true, 'Accredited transplant facilities'),
  ('UG', 'Uganda', true, 18, true, true, 'Hospital-verified organ matching')
on conflict (code) do nothing;
