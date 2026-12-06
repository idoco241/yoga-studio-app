import { createContext, useContext } from 'react';

export interface Translations {
  nav: { home: string; classes: string; bookings: string; passes: string; profile: string; manage: string };
  tagline: string;
  welcome: string[];
  bookClass: string;
  classesThisWeek: string;
  viewAllBookings: string;
  noClassesThisWeek: string;
  upcoming: string;
  past: string;
  noUpcoming: string;
  confirmed: string;
  details: string;
  showAllPast: (n: number) => string;
  showLess: string;
  manageClasses: string;
  waitlist: string;
  classBooked: string;
  classBookedSub: (name: string) => string;
  classesTitle: string;
  all: string;
  booked: string;
  started: string;
  minutes: (n: number) => string;
  noClassesDay: string;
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
  profileMenu: {
    myBookings: string;
    myProfile: string;
    passHistory: string;
    notifications: string;
    help: string;
  };
  save: string;
  saved: string;
  nameRequired: string;
  emailCantChange: string;
  passHistorySub: string;
  notificationsOn: string;
  notificationsOff: string;
  notificationsAbout: string;
  notificationsBlocked: string;
  notificationsWeb: string;
  turnOnNotifications: string;
  openSettings: string;
  helpHowItWorks: string;
  helpFaq: { q: string; a: string }[];
  helpCancelQ: string;
  helpCancelA: (hours: number) => string;
  contactStudio: string;
  contactCall: (name: string) => string;
  contactEmail: (name: string) => string;
  contactWhatsappGroup: string;
  contactAtStudio: string;
  deleteAccount: string;
  deleteMyAccount: string;
  deleteAccountWhat: string;
  deleteAccountItems: string[];
  deleteAccountBalance: (balance: string) => string;
  deleteAccountFinal: string;
  deleteAccountConfirmTitle: string;
  deleteAccountConfirmBody: string;
  accountDeleted: string;
  deleteStaffAccount: (contact: string) => string;
  signIn: string;
  signUp: string;
  signOut: string;
  signOutConfirm: string;
  emailLabel: string;
  passwordLabel: string;
  displayNameLabel: string;
  noAccount: string;
  haveAccount: string;
  checkEmail: string;
  manageTitle: string;
  roster: string;
  participants: string;
  noParticipants: string;
  addClass: string;
  noManagedClasses: string;
  addClassHint: string;
  recentClasses: string;
  cancelClass: string;
  cancelClassConfirm: (title: string, when: string, booked: number) => string;
  saveChanges: string;
  capacityBelowBooked: (n: string) => string;
  saveClass: string;
  classTitleLabel: string;
  categoryLabel: string;
  lessonNamesLabel: string;
  customName: string;
  editPresets: string;
  presetsTitle: string;
  categoriesHint: string;
  lessonNamesHint: string;
  addPresetPlaceholder: string;
  deletePresetTitle: (name: string) => string;
  deleteCategoryBody: string;
  deleteTitleBody: string;
  delete: string;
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
  priceList: string;
  lessonsCount: (n: number) => string;
  unlimitedLessons: string;
  passPolicy: (hours: number) => string;
  howToGetPass: string;
  checkoutTitle: string;
  checkoutError: string;
  checkoutConfirming: string;
  checkoutConfirmingBody: string;
  checkoutPaid: string;
  checkoutPaidBody: string;
  checkoutPending: string;
  checkoutPendingBody: string;
  checkoutFailed: string;
  checkoutFailedBody: string;
  checkoutCancelled: string;
  checkoutCancelledBody: string;
  done: string;
  cameraPermissionDenied: string;
  supplierDocType: string;
  fillRequired: (fields: string) => string;
  requiredField: string;
  suppliers: string;
  suppliersHint: string;
  searchSuppliers: string;
  addSupplier: string;
  deleteSupplierBody: string;
  supplierInUse: string;
  supplierNameTaken: string;
  supplierSaveFailed: string;
  reviewScan: string;
  scanReviewHint: string;
  scanUnreadHint: string;
  supplierExemptReceipt: string;
  discardScan: string;
  discardScanTitle: string;
  discardScanBody: string;
  discard: string;
  viewReport: string;
  reports: string;
  reportsRowSub: string;
  reportsSub: string;
  reportsHint: string;
  incomeReport: string;
  expensesReport: string;
  reportSummary: (count: number, total: string) => string;
  downloadShare: string;
  noIncome: string;
  docCancelled: string;
  docCancellation: string;
  reportLoadFailed: string;
  reportFileFailed: string;
  shareUnavailable: string;
  newSupplierTitle: string;
  supplierNameLabel: string;
  supplierVatLabel: string;
  supplierEmailLabel: string;
  optional: string;
  supplierNameRequired: string;
  supplierVatInvalid: string;
  supplierEmailInvalid: string;
  supplierVatDuplicate: string;
  supplierAlreadyExists: (name: string) => string;
  supplierAddFailed: string;
  noSuppliers: string;
  addSupplierNamed: (name: string) => string;
  choosePdf: string;
  attachmentTooLarge: string;
  attachmentFailed: string;
  expenseTypes: string;
  expenseTypesHint: string;
  expenseTypeSaveFailed: string;
  expenseTypeInUse: string;
  expenseTypeExists: string;
  deleteExpenseTypeBody: string;
  instructorPay: string;
  instructorPayRowSub: string;
  myLessonsCount: string;
  myLessonsRowSub: string;
  instructorPaySub: string;
  instructorPayLoadFailed: string;
  rateSaveFailed: string;
  rateNotSet: string;
  ownerNotPaid: string;
  paidAmount: (amount: string) => string;
  paidOn: (date: string) => string;
  notPaidYet: string;
  groupParticipants: string;
  privateParticipants: string;
  amountDue: string;
  ratesTitle: string;
  groupRate: string;
  privateRate: string;
  ratesHint: string;
  recordPayment: string;
  recordPaymentHint: string;
  classesThisMonth: string;
  noClassesHeld: string;
  groupLesson: string;
  privateLesson: string;
  participantsCount: (n: number) => string;
  billableHint: string;
  amountPaid: string;
  instructorDocument: string;
  instructorDocNeeded: string;
  alreadyPaid: string;
  addInstructorTypeHint: string;
  expenses: string;
  expensesSub: string;
  expensesRowSub: string;
  scanReceipt: string;
  enterManually: string;
  takePhoto: string;
  chooseFromGallery: string;
  receiptScanned: string;
  receiptScannedBody: string;
  expenseSaveFailed: string;
  expensesLoadFailed: string;
  noExpenses: string;
  expenseProcessing: string;
  expenseDraft: string;
  monthTotal: string;
  newExpense: string;
  supplier: string;
  supplierPlaceholder: string;
  newSupplierHint: string;
  expenseType: string;
  amountInclVat: string;
  noVatOnExpense: string;
  supplierDocument: string;
  documentNumber: string;
  date: string;
  expensePaid: string;
  receiptPhoto: string;
  attachReceipt: string;
  remove: string;
  saveExpense: string;
  expenseNeedSupplier: string;
  expenseNeedType: string;
  expenseNeedAmount: string;
  purchases: string;
  receipt: string;
  howToGetPassBody: (name: string) => string;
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
  swipeToDelete: string;
  deleteClass: string;
  usersTitle: string;
  staffSection: string;
  clientsSection: string;
  roleOwner: string;
  roleInstructor: string;
  addInstructorHint: string;
  makeInstructor: string;
  makeInstructorConfirm: (name: string) => string;
  removeInstructor: string;
  removeInstructorConfirm: (name: string) => string;
  instructorHasClasses: (count: string) => string;
  imageLabel: string;
  fromGallery: string;
  imageUploadFailed: string;
}

export const translations: Translations = {
  nav: { home: 'Home', classes: 'Classes', bookings: 'Bookings', passes: 'Passes', profile: 'Profile', manage: 'Manage' },
  tagline: 'Move. Breathe. Be.',
  welcome: ['Welcome to your space', 'for balance and well-being.'],
  bookClass: 'Book a Class',
  classesThisWeek: 'Your Classes This Week',
  viewAllBookings: 'View All Bookings',
  noClassesThisWeek: 'No classes booked for the next 7 days',
  upcoming: 'Upcoming',
  past: 'Past',
  noUpcoming: 'No upcoming classes',
  confirmed: 'Confirmed',
  details: 'Details',
  showAllPast: (n) => `Show all ${n} past classes`,
  showLess: 'Show less',
  manageClasses: 'Manage Classes',
  waitlist: 'Waitlist',
  classBooked: 'Class booked!',
  classBookedSub: (name) => `You're registered for ${name}`,
  classesTitle: 'Classes',
  all: 'All',
  booked: 'Booked',
  started: 'Started',
  minutes: (n) => `${n} min`,
  noClassesDay: 'No classes',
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
  profileMenu: {
    myBookings: 'My Bookings',
    myProfile: 'My Profile',
    passHistory: 'Pass History',
    notifications: 'Notifications',
    help: 'Help & Support',
  },
  save: 'Save',
  saved: 'Saved',
  nameRequired: 'Please enter your name',
  emailCantChange: "Your sign-in email can't be changed here.",
  passHistorySub: 'Passes added, lessons used and credits returned.',
  notificationsOn: 'Notifications are on',
  notificationsOff: 'Notifications are off',
  notificationsAbout: 'The studio uses notifications for updates about your classes.',
  notificationsBlocked: 'Notifications are blocked for this app. Turn them on in your phone settings.',
  notificationsWeb: 'Notifications are available in the mobile app.',
  turnOnNotifications: 'Turn On Notifications',
  openSettings: 'Open Settings',
  helpHowItWorks: 'How it works',
  helpFaq: [
    {
      q: 'How do I book a class?',
      a: 'Open Classes, pick a class and tap Book. Booking uses one lesson from your pass, or is covered by an unlimited pass.',
    },
    {
      q: 'How do I get a pass?',
      a: 'Pay at the studio and the pass will be added to your account. You can see your balance on the Passes tab.',
    },
    {
      q: 'What if the class is full?',
      a: 'You can join the waitlist for free. If a spot opens, you are moved in automatically and a lesson is used from your pass.',
    },
  ],
  helpCancelQ: 'Can I cancel a booking?',
  helpCancelA: (hours) =>
    `Yes, from My Bookings. Cancel at least ${hours} hours before the class and the lesson returns to your pass; later cancellations use the lesson.`,
  contactStudio: 'Contact the studio',
  contactCall: (name) => `Call ${name}`,
  contactEmail: (name) => `Email ${name}`,
  contactWhatsappGroup: 'Studio WhatsApp group',
  contactAtStudio: 'Ask us at the studio before or after class.',
  deleteAccount: 'Delete Account',
  deleteMyAccount: 'Delete My Account',
  deleteAccountWhat: 'Deleting your account permanently removes:',
  deleteAccountItems: [
    'Your profile, name and email',
    'Your passes and any lessons left on them',
    'Your booking and pass history',
    'Your upcoming bookings (your spots are freed for others)',
  ],
  deleteAccountBalance: (balance) => `You still have an active pass (${balance}). It will be lost and cannot be restored.`,
  deleteAccountFinal: "This can't be undone.",
  deleteAccountConfirmTitle: 'Delete your account?',
  deleteAccountConfirmBody: 'Your account and all its data will be permanently deleted.',
  accountDeleted: 'Your account has been deleted',
  deleteStaffAccount: (contact) => `Staff accounts can't be deleted from the app. Please contact ${contact} to remove your account.`,
  signIn: 'Sign In',
  signUp: 'Sign Up',
  signOut: 'Sign Out',
  signOutConfirm: 'Are you sure you want to sign out?',
  emailLabel: 'Email',
  passwordLabel: 'Password',
  displayNameLabel: 'Full Name',
  noAccount: "Don't have an account?",
  haveAccount: 'Already have an account?',
  checkEmail: 'Check your email to confirm your account',
  manageTitle: 'Manage',
  roster: 'Roster',
  participants: 'Participants',
  noParticipants: 'No participants yet',
  addClass: 'Add Class',
  noManagedClasses: 'No upcoming classes',
  addClassHint: 'Tap + to schedule one',
  recentClasses: 'Recent — last 7 days',
  cancelClass: 'Cancel Class',
  cancelClassConfirm: (title, when, booked) =>
    `Cancel "${title}" on ${when}?` +
    (booked > 0 ? `\n\n${booked === 1 ? '1 booked client' : `${booked} booked clients`} will get the lesson back.` : ''),
  saveChanges: 'Save Changes',
  capacityBelowBooked: (n) => `Capacity can't be lower than the ${n} clients already booked.`,
  saveClass: 'Save Class',
  classTitleLabel: 'Class Title',
  categoryLabel: 'Category',
  lessonNamesLabel: 'Lesson Names',
  customName: 'Or type a custom name',
  editPresets: 'Edit lists',
  presetsTitle: 'Categories & Names',
  categoriesHint: 'Shown as filters on the Classes tab. Renaming one renames it on every class.',
  lessonNamesHint: 'Quick picks for the class name. A custom name can still be typed.',
  addPresetPlaceholder: 'Add new…',
  deletePresetTitle: (name) => `Delete "${name}"?`,
  deleteCategoryBody: 'Classes in this category keep it, but it stops being offered for new classes and as a filter.',
  deleteTitleBody: 'Existing classes keep their name.',
  delete: 'Delete',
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
  priceList: 'Price List',
  lessonsCount: (n) => (n === 1 ? '1 lesson' : `${n} lessons`),
  unlimitedLessons: 'Unlimited lessons',
  passPolicy: (hours) =>
    `Passes are valid for any class, counted from the day you get them. Cancel at least ${hours} hours before a class to get the lesson back.`,
  howToGetPass: 'How to get a pass',
  checkoutTitle: 'Secure Payment',
  checkoutError: 'Online payment is not available right now. Please try again later or contact the studio.',
  checkoutConfirming: 'Confirming your payment…',
  checkoutConfirmingBody: 'This usually takes a few seconds.',
  checkoutPaid: 'Your pass is ready',
  checkoutPaidBody: 'The pass was added to your account, and the receipt was sent to your email.',
  checkoutPending: 'Payment received',
  checkoutPendingBody: 'Your pass will appear in your account within a few minutes. If it does not, contact the studio.',
  checkoutFailed: 'Payment did not go through',
  checkoutFailedBody: 'You were not charged. You can try again with another card.',
  checkoutCancelled: 'Payment cancelled',
  checkoutCancelledBody: 'You were not charged.',
  done: 'Done',
  cameraPermissionDenied: 'RSYoga has no access to the camera. Allow it in Settings to photograph receipts.',
  supplierDocType: 'Supplier document type',
  fillRequired: (fields) => `Fill in the required fields: ${fields}.`,
  requiredField: 'Required by iCount',
  suppliers: 'Suppliers',
  suppliersHint: 'Suppliers are kept in iCount. Changes here are made in iCount, and suppliers added there appear here.',
  searchSuppliers: 'Search suppliers',
  addSupplier: 'Add supplier',
  deleteSupplierBody: 'The supplier will be deleted in iCount.',
  supplierInUse: "iCount can't delete a supplier that has expenses recorded.",
  supplierNameTaken: 'A supplier with this name already exists.',
  supplierSaveFailed: 'Could not save the change in iCount. Try again.',
  reviewScan: 'Review Scanned Receipt',
  scanReviewHint: 'iCount filled in what it read from the receipt. Check every field and correct anything; the expense is saved in iCount only when you press Save.',
  scanUnreadHint: 'iCount could not read the details from this receipt. Fill them in and save.',
  supplierExemptReceipt: 'Receipt from an exempt dealer (קבלה מעוסק פטור)',
  discardScan: 'Discard this scan',
  discardScanTitle: 'Discard this scan?',
  discardScanBody: 'Nothing from this receipt will be saved in iCount.',
  discard: 'Discard',
  viewReport: 'View',
  reports: 'Monthly Reports',
  reportsRowSub: 'Income and expenses for the accountant',
  reportsSub: 'Read live from iCount. View each report as a spreadsheet, or share it as an Excel file (save to Files, WhatsApp, email…).',
  reportsHint: 'Includes everything in iCount for that month, also documents and expenses entered directly in iCount. Tap an income document to open it.',
  incomeReport: 'Income',
  expensesReport: 'Expenses',
  reportSummary: (count, total) => `${count} ${count === 1 ? 'item' : 'items'} · ${total}`,
  downloadShare: 'Share',
  noIncome: 'No income documents this month',
  docCancelled: 'Cancelled',
  docCancellation: 'Cancellation document',
  reportLoadFailed: 'Could not load the reports from iCount.',
  reportFileFailed: 'Could not create the report file.',
  shareUnavailable: 'Sharing is not available on this device.',
  newSupplierTitle: 'New Supplier',
  supplierNameLabel: 'Supplier name',
  supplierVatLabel: 'ID / business number (ת.ז./ע.מ./ח.פ.)',
  supplierEmailLabel: 'Email',
  optional: 'Optional',
  supplierNameRequired: 'Enter the supplier name.',
  supplierVatInvalid: 'That ID / business number is not valid.',
  supplierEmailInvalid: 'That email address is not valid.',
  supplierVatDuplicate: 'iCount already has a supplier with that ID / business number.',
  supplierAlreadyExists: (name) => `"${name}" is already a supplier in iCount, so it was selected.`,
  supplierAddFailed: 'Could not add the supplier in iCount.',
  noSuppliers: 'No suppliers in iCount yet. Type a name to add one.',
  addSupplierNamed: (name) => `Add new supplier "${name}"`,
  choosePdf: 'PDF file',
  attachmentTooLarge: 'That file is too large. Attach a file under 5 MB.',
  attachmentFailed: 'Could not attach that file.',
  expenseTypes: 'Expense Types',
  expenseTypesHint: 'These are the expense types in iCount. Changes here are saved in iCount, and changes made in iCount appear here.',
  expenseTypeSaveFailed: 'Could not save the change in iCount.',
  expenseTypeInUse: 'iCount does not allow deleting this type, probably because expenses already use it.',
  expenseTypeExists: 'That type already exists.',
  deleteExpenseTypeBody: 'It will be deleted in iCount too.',
  instructorPay: 'Instructor Pay',
  instructorPayRowSub: 'Participants per instructor, rates and monthly payments',
  myLessonsCount: 'My Lessons Count',
  myLessonsRowSub: 'Participants in your lessons this month',
  instructorPaySub: 'Counts everyone who attended, plus late cancellations that were charged. On-time cancellations and cancelled classes don’t count.',
  instructorPayLoadFailed: 'Could not load the counts.',
  rateSaveFailed: 'Could not save the rate.',
  rateNotSet: 'Not set',
  ownerNotPaid: 'Owner',
  paidAmount: (amount) => `Paid ${amount}`,
  paidOn: (date) => `Paid on ${date}`,
  notPaidYet: 'Not paid yet',
  groupParticipants: 'Group participants',
  privateParticipants: 'Private participants',
  amountDue: 'Amount due',
  ratesTitle: 'Pay per participant',
  groupRate: 'Group lesson',
  privateRate: 'Private lesson',
  ratesHint: 'A new rate applies from today. Lessons already given keep the rate they had.',
  recordPayment: 'Record Payment',
  recordPaymentHint: 'Saved in iCount as an expense under the instructor’s supplier card, so it is included in the monthly report.',
  classesThisMonth: 'Lessons this month',
  noClassesHeld: 'No lessons given this month yet',
  groupLesson: 'Group',
  privateLesson: 'Private',
  participantsCount: (n) => (n === 1 ? '1 participant' : `${n} participants`),
  billableHint: 'Only lessons that already took place are counted.',
  amountPaid: 'Amount paid',
  instructorDocument: 'Instructor’s document',
  instructorDocNeeded: 'Choose the instructor’s document type and enter its number.',
  alreadyPaid: 'This month was already recorded for this instructor.',
  addInstructorTypeHint: 'Tip: add an expense type such as “שכר מדריכים” in iCount for instructor payments.',
  expenses: 'Expenses',
  expensesSub: 'Saved in iCount. Expenses added directly in iCount appear here too, and all of them go into the monthly report to the accountant.',
  expensesRowSub: 'Scan receipts and track this month’s expenses',
  scanReceipt: 'Scan Receipt',
  enterManually: 'Enter Manually',
  takePhoto: 'Take Photo',
  chooseFromGallery: 'Choose from Gallery',
  receiptScanned: 'Receipt sent',
  receiptScannedBody: 'iCount is reading the receipt. It appears in the list once processed; check the details in iCount.',
  expenseSaveFailed: 'Could not save the expense. Please try again.',
  expensesLoadFailed: 'Could not load expenses from iCount.',
  noExpenses: 'No expenses this month',
  expenseProcessing: 'Processing…',
  expenseDraft: 'Draft',
  monthTotal: 'Month total',
  newExpense: 'New Expense',
  supplier: 'Supplier',
  supplierPlaceholder: 'Search or type a business name',
  newSupplierHint: 'A new supplier will be added in iCount.',
  expenseType: 'Expense type',
  amountInclVat: 'Amount (incl. VAT)',
  noVatOnExpense: 'No VAT on this expense',
  supplierDocument: 'Supplier document',
  documentNumber: 'Document number',
  date: 'Date',
  expensePaid: 'Already paid',
  receiptPhoto: 'Receipt (photo or PDF, optional)',
  attachReceipt: 'Attach Photo or PDF',
  remove: 'Remove',
  saveExpense: 'Save Expense',
  expenseNeedSupplier: 'Choose a supplier from the list, or add a new one.',
  expenseNeedType: 'Choose an expense type.',
  expenseNeedAmount: 'Enter the amount.',
  purchases: 'Purchases',
  receipt: 'Receipt',
  howToGetPassBody: (name) => `Pay at the studio or contact ${name}, and the pass will be added to your account.`,
  usesOneLesson: (n) => `Booking uses 1 of your ${n} lessons`,
  coveredByUnlimited: 'Covered by your unlimited pass',
  needPassToBook: 'You need an active pass to book this class',
  cancelBookingTitle: 'Cancel Booking',
  cancelRefund: 'Your lesson credit will be returned to your balance.',
  cancelForfeit: (hours) => `It is less than ${hours} hours before the class, so the lesson credit will not be returned.`,
  cancelWaitlist: 'You will be removed from the waitlist.',
  clientsTitle: 'Clients',
  clientsAndPasses: 'Users & Passes',
  clientsAndPassesSub: 'Clients, instructors, balances and passes',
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
  swipeToDelete: 'Swipe right to delete',
  deleteClass: 'Delete Class',
  usersTitle: 'Users',
  staffSection: 'Instructors',
  clientsSection: 'Clients',
  roleOwner: 'Owner',
  roleInstructor: 'Instructor',
  addInstructorHint: 'To add an instructor, open a client below and tap "Make Instructor".',
  makeInstructor: 'Make Instructor',
  makeInstructorConfirm: (name) =>
    `${name} will be able to create, edit and cancel classes and see all clients. They will see the Manage tab the next time they open the app.`,
  removeInstructor: 'Remove',
  removeInstructorConfirm: (name) => `${name} will become a regular client again.`,
  instructorHasClasses: (count) =>
    `This instructor still teaches ${count} upcoming ${count === '1' ? 'class' : 'classes'}. Give them to another instructor (or cancel them) first.`,
  imageLabel: 'Picture',
  fromGallery: 'Phone',
  imageUploadFailed: "The photo couldn't be uploaded. Check the connection and try again.",
};

export interface LocaleContextValue {
  t: Translations;
}

export const LocaleContext = createContext<LocaleContextValue>({ t: translations });

export const useLocale = () => useContext(LocaleContext);
