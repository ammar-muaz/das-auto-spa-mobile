export type BookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Assigned'
  | 'En Route'
  | 'In Progress'
  | 'Completion Pending'
  | 'Issue/Delayed'
  | 'Completed'
  | 'Cancelled';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  address?: string;
  role: 'customer' | 'admin' | 'serviceProvider';
}

export interface Service {
  id: string;
  name: string;
  description: string;
  duration: string;
  price: number;
  features: string[];
}

export interface BookingRow {
  id: string;
  booking_id: string;
  user_id: string;
  customer_name: string;
  service_name: string;
  scheduled_date: string;
  time_slot: string;
  address: string;
  car_details: string;
  amount: number;
  status: BookingStatus;
  payment_method: string | null;
  payment_status: string | null;
  assigned_to: string | null;
  proof_of_completion_url: string | null;
  special_instructions: string | null;
  created_at: string;
}

export interface BookingDraft {
  service?: Service;
  aiAnalysis?: {
    dirtLevel: 'Clean' | 'Moderate' | 'Very Dirty';
    imageUrl: string;
  };
  carDetails?: {
    carBrand: string;
    carModel: string;
    carType: string;
    plateNumber: string;
    carColor: string;
  };
  schedule?: {
    address: string;
    selectedArea: string;
    postcode: string;
    date: string;
    timeSlot: string;
    travelFee: number;
  };
  paymentMethod?: 'cash' | 'online_banking';
  specialInstructions?: string;
  paymentProof?: {
    uri: string;
    mimeType: string;
    name: string;
  };
}
