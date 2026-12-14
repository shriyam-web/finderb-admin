export type MerchantRequest = {
  id: string;
  name: string;
  email: string;
  category: string;
  city: string | null;
  state?: string | null;
  slug?: string | null;
  date: string;
  registrationNumber: string | null;
  onboardSource: "self" | "admin" | null;
  signupClient?: "website" | "mobile" | null;
  createdAt: string | null;
  holdReason: string | null;
  holdAt: string | null;
  profilePictureUrl?: string | null;
};
