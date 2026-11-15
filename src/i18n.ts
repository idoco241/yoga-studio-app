import { createContext, useContext } from 'react';

export interface Translations {
  nav: { home: string; classes: string; bookings: string; passes: string; profile: string; manage: string };
  tagline: string;
  welcome: string[];
  bookClass: string;
  classesThisWeek: string;
  viewAllBookings: string;
  classBooked: string;
  classBookedSub: (name: string) => string;
  classesTitle: string;
  classTabs: string[];
  book: string;
  with: (name: string) => string;
  bookingsTitle: string;
  cancel: string;
  reschedule: string;
  bookingCancelled: string;
  noBookings: string;
  noBookingsSub: string;
  browseClasses: string;
  profileTitle: string;
  profileMenu: string[];
  signIn: string;
  signUp: string;
  signOut: string;
  emailLabel: string;
  passwordLabel: string;
  displayNameLabel: string;
  noAccount: string;
  haveAccount: string;
  checkEmail: string;
  manageTitle: string;
  roster: string;
  attended: string;
  addClass: string;
  noManagedClasses: string;
  saveClass: string;
  classTitleLabel: string;
  categoryLabel: string;
  dateTimeLabel: string;
  durationLabel: string;
  capacityLabel: string;
  locationLabel: string;
  passesTitle: string;
  myPasses: string;
  buyPass: string;
  availablePasses: string;
  noActivePass: string;
  noActivePassSub: string;
  lessonsLeft: (n: number) => string;
  unlimitedUntil: (date: string) => string;
  validUntil: (date: string) => string;
  validDays: (n: number) => string;
  buy: string;
  checkoutSoonTitle: string;
  checkoutSoonBody: string;
  usesOneLesson: (n: number) => string;
  coveredByUnlimited: string;
  needPassToBook: string;
  cancelBookingTitle: string;
  cancelRefund: string;
  cancelForfeit: (hours: number) => string;
  cancelWaitlist: string;
  clientsTitle: string;
  clientsAndPasses: string;
  clientsAndPassesSub: string;
  searchClients: string;
  noClients: string;
  addPass: string;
  addPassConfirm: (pass: string, client: string) => string;
  passAdded: string;
  history: string;
  noHistory: string;
  ledgerReason: Record<string, string>;
}

export const translations: Translations = {
  nav: { home: 'Home', classes: 'Classes', bookings: 'Bookings', passes: 'Passes', profile: 'Profile', manage: 'Manage' },
  tagline: 'Move. Breathe. Be.',
  welcome: ['Welcome to your space', 'for balance and well-being.'],
  bookClass: 'Book a Class',
  classesThisWeek: 'Your Classes This Week',
  viewAllBookings: 'View All Bookings',
  classBooked: 'Class booked!',
  classBookedSub: (name) => `You're registered for ${name}`,
  classesTitle: 'Classes',
  classTabs: ['All', 'Yoga', 'Meditation', 'Specialty'],
  book: 'Book',
  with: (name) => `with ${name}`,
  bookingsTitle: 'Bookings',
  cancel: 'Cancel',
  reschedule: 'Reschedule',
  bookingCancelled: 'Booking cancelled',
  noBookings: 'No Bookings Yet',
  noBookingsSub: 'Browse our schedule to book your first class',
  browseClasses: 'Browse Classes',
  profileTitle: 'Profile',
  profileMenu: ['My Bookings', 'My Profile', 'Purchase History', 'Notifications', 'Help & Support'],
  signIn: 'Sign In',
  signUp: 'Sign Up',
  signOut: 'Sign Out',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  displayNameLabel: 'Full Name',
  noAccount: "Don't have an account?",
  haveAccount: 'Already have an account?',
  checkEmail: 'Check your email to confirm your account',
  manageTitle: 'Manage',
  roster: 'Roster',
  attended: 'Attended',
  addClass: 'Add Class',
  noManagedClasses: 'No upcoming classes',
  saveClass: 'Save Class',
  classTitleLabel: 'Class Title',
  categoryLabel: 'Category',
  dateTimeLabel: 'Date & Time',
  durationLabel: 'Duration (minutes)',
  capacityLabel: 'Max Capacity',
  locationLabel: 'Location',
  passesTitle: 'Passes',
  myPasses: 'My Passes',
  buyPass: 'Buy a Pass',
  availablePasses: 'Available Passes',
  noActivePass: 'No active pass',
  noActivePassSub: 'Get a pass to start booking classes',
  lessonsLeft: (n) => (n === 1 ? '1 lesson left' : `${n} lessons left`),
  unlimitedUntil: (date) => `Unlimited until ${date}`,
  validUntil: (date) => `Valid until ${date}`,
  validDays: (n) => `Valid for ${n} days`,
  buy: 'Buy',
  checkoutSoonTitle: 'Online payment is coming soon',
  checkoutSoonBody: 'For now, pay at the studio and the pass will be added to your account.',
  usesOneLesson: (n) => `Booking uses 1 of your ${n} lessons`,
  coveredByUnlimited: 'Covered by your unlimited pass',
  needPassToBook: 'You need an active pass to book this class',
  cancelBookingTitle: 'Cancel Booking',
  cancelRefund: 'Your lesson credit will be returned to your balance.',
  cancelForfeit: (hours) => `It is less than ${hours} hours before the class, so the lesson credit will not be returned.`,
  cancelWaitlist: 'You will be removed from the waitlist.',
  clientsTitle: 'Clients',
  clientsAndPasses: 'Clients & Passes',
  clientsAndPassesSub: 'Balances, history and adding passes',
  searchClients: 'Search clients',
  noClients: 'No clients found',
  addPass: 'Add Pass',
  addPassConfirm: (pass, client) => `Add "${pass}" to ${client}?`,
  passAdded: 'Pass added',
  history: 'History',
  noHistory: 'No activity yet',
  ledgerReason: {
    grant: 'Pass added',
    purchase: 'Pass purchased',
    booking: 'Booked',
    refund: 'Cancelled — credit returned',
    class_cancelled: 'Class cancelled — credit returned',
  },
};

export interface LocaleContextValue {
  t: Translations;
}

export const LocaleContext = createContext<LocaleContextValue>({ t: translations });

export const useLocale = () => useContext(LocaleContext);
