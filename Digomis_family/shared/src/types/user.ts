export interface User {
  _id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  phone?: string;
  families: string[];
  activeFamilyId?: string;
  notificationPrefs: {
    push: boolean;
    email: boolean;
    locationSharing: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

/** Nom et email se modifient dans le portail Digomis. */
export interface UpdateProfileData {
  phone: string | null;
}
