-- ChipIn.us MVP schema
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  full_name text,
  created_at timestamptz default now()
);

create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  captain_id uuid references users(id),
  captain_token text unique,
  title text not null,
  budget_per_person integer not null,
  golfers integer not null,
  nights integer not null,
  destination text,
  travel_month text,
  start_date date,
  end_date date,
  status text default 'draft',
  selected_package_id uuid,
  timeline jsonb,
  tee_times_locked boolean default false,
  notified_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists trip_packages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  package_name text not null,
  price_per_person integer not null,
  payload jsonb,
  created_at timestamptz default now()
);

alter table trips
  add column if not exists captain_token text;

create unique index if not exists idx_trips_captain_token
  on trips (captain_token);

alter table trips
  add constraint trips_selected_package_fk
  foreign key (selected_package_id)
  references trip_packages(id);

create table if not exists trip_votes (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  voter_id uuid references users(id),
  package_id uuid references trip_packages(id),
  vote text check (vote in ('yes', 'no', 'maybe')),
  created_at timestamptz default now()
);

create table if not exists trip_pots (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  stripe_payment_intent_id text,
  total_amount integer not null,
  currency text default 'USD',
  status text default 'collecting',
  created_at timestamptz default now()
);

create table if not exists trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  email text,
  token text unique not null,
  status text default 'pending',
  responded_at timestamptz,
  guest_name text,
  tee_time_pref text,
  tee_time_slot text,
  created_at timestamptz default now()
);

create table if not exists advertisers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  website_url text,
  contact_email text,
  status text default 'active',
  created_at timestamptz default now()
);

create table if not exists ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid references advertisers(id) on delete cascade,
  name text not null,
  placement text not null,
  pricing_model text check (pricing_model in ('cpm', 'cpc', 'flat')) default 'flat',
  status text default 'active',
  start_at timestamptz,
  end_at timestamptz,
  budget_cents integer,
  cpm_cents integer,
  cpc_cents integer,
  target_url text not null,
  created_at timestamptz default now()
);

create table if not exists ad_creatives (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references ad_campaigns(id) on delete cascade,
  name text not null,
  image_url text,
  alt_text text,
  headline text,
  body text,
  cta_label text default 'Learn More',
  background_hex text default '#102b57',
  weight integer default 1,
  status text default 'active',
  created_at timestamptz default now()
);

create table if not exists ad_events (
  id uuid primary key default gen_random_uuid(),
  creative_id uuid references ad_creatives(id) on delete cascade,
  campaign_id uuid references ad_campaigns(id) on delete cascade,
  event_type text check (event_type in ('impression', 'click')) not null,
  session_id text,
  page_path text,
  user_agent text,
  ip_hash text,
  created_at timestamptz default now()
);

create table if not exists ad_leads (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  contact_name text not null,
  email text not null,
  website_url text,
  monthly_budget_cents integer,
  notes text,
  status text default 'new',
  created_at timestamptz default now()
);

create index if not exists idx_ad_campaigns_placement_status
  on ad_campaigns (placement, status);

create index if not exists idx_ad_creatives_campaign_status
  on ad_creatives (campaign_id, status);

create index if not exists idx_ad_events_campaign_type_created
  on ad_events (campaign_id, event_type, created_at desc);

create index if not exists idx_ad_leads_status_created
  on ad_leads (status, created_at desc);

create table if not exists trip_bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  package_id uuid references trip_packages(id) on delete set null,
  category text check (category in ('golf', 'lodging', 'event', 'transport', 'other')) not null,
  vendor text not null,
  item_name text not null,
  booking_url text,
  external_booking_ref text,
  booking_status text check (booking_status in ('planned', 'hold', 'pending_payment', 'booked', 'failed', 'cancelled')) default 'planned',
  amount_cents integer,
  currency text default 'USD',
  start_at timestamptz,
  end_at timestamptz,
  booked_by text,
  metadata jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists trip_booking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references trip_bookings(id) on delete cascade,
  trip_id uuid references trips(id) on delete cascade,
  event_type text check (event_type in ('created', 'status_changed', 'confirmation_added', 'notes')) not null,
  from_status text,
  to_status text,
  note text,
  payload jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_trip_bookings_trip_created
  on trip_bookings (trip_id, created_at desc);

create index if not exists idx_trip_bookings_status
  on trip_bookings (trip_id, booking_status);

create index if not exists idx_trip_booking_events_booking_created
  on trip_booking_events (booking_id, created_at desc);

create table if not exists trip_contributions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  invite_id uuid references trip_invites(id) on delete set null,
  payer_email text,
  payer_name text,
  amount_due_cents integer not null,
  amount_paid_cents integer default 0,
  currency text default 'USD',
  status text check (status in ('pending', 'partial', 'paid', 'cancelled')) default 'pending',
  stripe_payment_intent_id text,
  paid_at timestamptz,
  metadata jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists trip_disbursements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  booking_id uuid references trip_bookings(id) on delete set null,
  amount_cents integer not null,
  currency text default 'USD',
  destination_account text,
  stripe_transfer_id text,
  status text check (status in ('pending', 'processing', 'paid', 'failed', 'cancelled')) default 'pending',
  requested_by text,
  note text,
  failure_reason text,
  requested_at timestamptz default now(),
  processed_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists trip_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade,
  entry_type text check (entry_type in ('contribution', 'disbursement', 'refund', 'adjustment')) not null,
  direction text check (direction in ('in', 'out')) not null,
  amount_cents integer not null,
  currency text default 'USD',
  reference_type text,
  reference_id uuid,
  description text,
  metadata jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_trip_contributions_trip_status
  on trip_contributions (trip_id, status);

create index if not exists idx_trip_contributions_invite
  on trip_contributions (invite_id);

create index if not exists idx_trip_disbursements_trip_status
  on trip_disbursements (trip_id, status);

create index if not exists idx_trip_ledger_entries_trip_created
  on trip_ledger_entries (trip_id, created_at desc);

create table if not exists saved_trip_options (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null,
  package_id text not null,
  option_payload jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (auth_user_id, package_id)
);

create index if not exists idx_saved_trip_options_user_updated
  on saved_trip_options (auth_user_id, updated_at desc);

create table if not exists draft_sessions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references trips(id) on delete cascade unique,
  status text check (status in ('active', 'closed')) default 'active',
  title text default 'Live Draft Party',
  video_room_url text,
  current_item_index integer default 0,
  created_by text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists draft_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references draft_sessions(id) on delete cascade,
  trip_id uuid references trips(id) on delete cascade,
  item_key text,
  item_label text not null,
  item_payload jsonb,
  sort_order integer not null default 0,
  status text check (status in ('pending', 'active', 'completed')) default 'pending',
  created_at timestamptz default now()
);

create table if not exists draft_votes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references draft_sessions(id) on delete cascade,
  trip_id uuid references trips(id) on delete cascade,
  item_id uuid references draft_items(id) on delete cascade,
  voter_key text not null,
  vote text check (vote in ('yes', 'no', 'maybe')) not null,
  created_at timestamptz default now(),
  unique (session_id, item_id, voter_key)
);

create table if not exists draft_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references draft_sessions(id) on delete cascade,
  trip_id uuid references trips(id) on delete cascade,
  event_type text not null,
  actor_role text,
  actor_key text,
  payload jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_draft_items_session_sort
  on draft_items (session_id, sort_order);

create index if not exists idx_draft_votes_session_item
  on draft_votes (session_id, item_id);

create index if not exists idx_draft_events_session_created
  on draft_events (session_id, created_at desc);
