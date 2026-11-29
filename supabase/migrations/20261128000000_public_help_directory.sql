create table if not exists public.help_directory_contacts (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  organization text not null default '',
  role text not null default '',
  category text not null check (category in ('representative', 'authority', 'emergency', 'helpline')),
  location_name text not null,
  location_aliases text[] not null default '{}',
  scope_label text not null,
  phone text,
  email text,
  website_url text,
  source_url text not null,
  description text not null default '',
  sort_order integer not null default 100,
  is_active boolean not null default true,
  verified_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (location_name, display_name)
);

create index if not exists help_directory_contacts_active_location_idx
  on public.help_directory_contacts (is_active, location_name, sort_order);

alter table public.help_directory_contacts enable row level security;

drop policy if exists "help_directory_contacts_public_read" on public.help_directory_contacts;
create policy "help_directory_contacts_public_read"
  on public.help_directory_contacts for select
  to anon, authenticated
  using (is_active);

revoke all on public.help_directory_contacts from anon, authenticated;
grant select on public.help_directory_contacts to anon, authenticated;
grant all on public.help_directory_contacts to service_role;

insert into public.help_directory_contacts (
  display_name, organization, role, category, location_name, location_aliases,
  scope_label, phone, email, website_url, source_url, description, sort_order, verified_at
) values
  (
    'Greater Noida Industrial Development Authority',
    'GNIDA',
    'City development authority',
    'authority',
    'Greater Noida',
    array['Greater Noida West', 'GNIDA', 'Alpha', 'Beta', 'Pari Chowk', 'Knowledge Park'],
    'Greater Noida',
    '0120 2336030',
    'authority@gnida.in',
    'https://www.greaternoidaauthority.in/',
    'https://gbnagar.nic.in/public-utility/greater-noida-industrial-development-authority/',
    'Official authority contact listed by Gautam Buddha Nagar district administration.',
    30,
    '2026-11-28'
  ),
  (
    'Dr. Mahesh Sharma',
    'Lok Sabha - Gautam Buddha Nagar',
    'Member of Parliament',
    'representative',
    'Greater Noida',
    array['Greater Noida West', 'GNIDA', 'Alpha', 'Beta', 'Pari Chowk', 'Knowledge Park'],
    'Gautam Buddha Nagar parliamentary constituency',
    '+91 9873444255',
    'drmaheshsharma333@gmail.com',
    'https://www.drmaheshsharma.com/contact/',
    'https://www.drmaheshsharma.com/contact/',
    'Contact information is published on the representative''s website. Constituency-wide representative; check the linked source for current details.',
    10,
    '2026-11-28'
  ),
  (
    'Tejpal Singh Nagar',
    'Uttar Pradesh Legislative Assembly',
    'Member of Legislative Assembly',
    'representative',
    'Greater Noida',
    array['Greater Noida West', 'GNIDA', 'Alpha', 'Beta', 'Pari Chowk', 'Knowledge Park'],
    'Dadri assembly constituency - confirm your constituency',
    '+91 9311011678',
    'tejpalnagarmladadri@gmail.com',
    'https://www.facebook.com/tejpalnagarMLA',
    'https://www.facebook.com/tejpalnagarMLA',
    'The public contact is listed on the representative''s page. Greater Noida includes multiple assembly areas; confirm your constituency before contacting.',
    20,
    '2026-11-28'
  ),
  (
    'Emergency Response Support System',
    'Government of India',
    'Police, fire and emergency response',
    'emergency',
    'India',
    '{}',
    'Pan-India',
    '112',
    null,
    'https://112.gov.in/',
    'https://112.gov.in/',
    'India''s single emergency response number.',
    10,
    '2026-11-28'
  ),
  (
    'Women Helpline',
    'Ministry of Women and Child Development',
    'Women''s assistance and support',
    'helpline',
    'India',
    '{}',
    'Pan-India',
    '181',
    null,
    'https://wcd.gov.in/women/help',
    'https://wcd.gov.in/women/help',
    'Government of India Women Helpline.',
    20,
    '2026-11-28'
  ),
  (
    'Child Helpline',
    'Ministry of Women and Child Development',
    'Support for children in need of care and protection',
    'helpline',
    'India',
    '{}',
    'Pan-India',
    '1098',
    null,
    'https://wcd.gov.in/child/child-helpline',
    'https://wcd.gov.in/child/child-helpline',
    'Government of India Child Helpline.',
    30,
    '2026-11-28'
  )
on conflict (location_name, display_name) do nothing;
