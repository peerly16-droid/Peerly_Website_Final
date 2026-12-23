export type UserRole = 'student' | 'admin' | 'super_admin';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  branch: string;
  year: string;
  collegeSerialNo?: string;
  verificationStatus: 'gmail_verified' | 'psit_verified';
  role: UserRole;
  createdAt: string;
}

export interface AdminInvite {
  id: string;
  email: string;
  grantedBy: string;
  createdAt: string;
}

export interface LostFoundItem {
  id: string;
  type: 'lost' | 'found';
  title: string;
  description: string;
  category: string;
  location: string;
  dateOccurred: string;
  imageDataUrl?: string;
  tags: string[];
  embedding?: number[];
  status: 'open' | 'claimed' | 'resolved';
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  createdAt: string;
}

export interface FindItMatch {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  dateOccurred: string;
  imageDataUrl?: string;
  ownerName: string;
  score: number;
  confidence: 'Top Match' | 'Possible Match' | 'Low';
}

export interface MarketplaceListing {
  id: string;
  title: string;
  description: string;
  price: number;
  category: string;
  condition: string;
  imageDataUrl?: string;
  tags: string[];
  embedding?: number[];
  contactNote?: string;
  status: 'available' | 'reserved' | 'sold';
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  createdAt: string;
}

export interface Community {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  ownerId: string;
  createdAt: string;
}

export interface SpherePost {
  id: string;
  communityId: string;
  communityName: string;
  postType: 'question' | 'discussion' | 'team_up';
  title: string;
  body: string;
  tags: string[];
  embedding?: number[];
  replyCount: number;
  ownerId: string;
  ownerName: string;
  ownerEmail?: string;
  createdAt: string;
}

export interface SphereComment {
  id: string;
  postId: string;
  body: string;
  ownerId: string;
  ownerName: string;
  createdAt: string;
}

export interface Notice {
  id: string;
  title: string;
  summary: string;
  rawText: string;
  category: string;
  deadline: string;
  targetBranches: string[];
  targetYears: string[];
  eligibilityUnclear: boolean;
  reminderMessage?: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  attachmentType?: string;
  status: 'published' | 'needs_review';
  ownerId: string;
  publishedByEmail: string;
  createdAt: string;
}

export interface SavedNotice {
  id: string;
  ownerId: string;
  noticeId: string;
  createdAt: string;
}
