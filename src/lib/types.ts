export type VisitType = 'acasa' | 'deplasare';

export interface Settings {
  display_name: string;
  tagline: string | null;
  bio: string | null;
  phone: string | null;
  instagram: string | null;
  offers_home: boolean;
  offers_travel: boolean;
  area_public: string | null;
  travel_area: string | null;
  travel_fee: number | null;
  travel_buffer_min: number;
  address: string | null;
  slot_step_min: number;
  buffer_min: number;
  min_notice_min: number;
  max_days_ahead: number;
  cancel_notice_min: number;
  auto_confirm: boolean;
  notify_email: string | null;
}

export interface Service {
  id: string;
  name: string;
  description: string | null;
  duration_min: number;
  price: number | null;
  price_note: string | null;
  active: boolean;
  sort: number;
}

export interface WorkingHour {
  id: string;
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface TimeOff {
  id: string;
  starts_at: string;
  ends_at: string;
  note: string | null;
}

export interface GalleryItem {
  id: string;
  path: string;
  alt: string;
  featured: boolean;
  sort: number;
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';

export interface Booking {
  id: string;
  service_id: string | null;
  service_name: string;
  starts_at: string;
  ends_at: string;
  client_name: string;
  client_phone: string;
  client_email: string | null;
  visit_type: VisitType;
  client_address: string | null;
  note: string | null;
  status: BookingStatus;
  source: 'online' | 'manual';
  created_at: string;
}
