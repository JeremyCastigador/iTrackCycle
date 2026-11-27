# iTrackCycle

iTrackCycle is a web-based management and financial tracking system for Filipino tricycle drivers. It helps them record earnings and expenses, monitor fuel and vehicles, and generate financial reports.

## Firebase and Cloudinary

For account help, contact [itrackcycle@gmail.com](mailto:itrackcycle@gmail.com).

The app reads Firebase and Cloudinary settings from Vite environment variables.
The supplied local values are in `.env.local` (ignored by Git). For another
environment, copy `.env.example` to `.env.local` and fill in the values.

- `src/firebase.js` exports the initialized `firebaseApp`, `realtimeDatabase`,
  `auth`, and `analyticsPromise`. Analytics resolves to `null` when the browser
  does not support Firebase Analytics.
- `src/cloudinary.js` exports `uploadImageToCloudinary(file)`, which uploads an
  image using the configured unsigned upload preset and returns Cloudinary's
  response. The preset must be configured as unsigned in Cloudinary.
- Sign in at `/login` or create an account at `/create-account`. Enable
  Email/Password and Google providers in Firebase Authentication before using
  these pages. Accounts can be created with either provider without email
  verification.
- Account setup recognizes active admins through `adminUsers/{uid}`. Active
  admins receive admin defaults and are not given a driver profile. Other
  authenticated accounts are initialized as drivers with `role: "driver"` in
  `drivers/{uid}`, plus default settings and a welcome notification. Signing in
  repairs missing driver profiles. The Firebase Auth UID is saved in
  `drivers/{uid}/uid`; admin authorization is based on `adminUsers`, not this
  client-writable profile role.
- Signed-in drivers can open **My profile** to upload a profile image. Images
  must be 5 MB or smaller; the secure Cloudinary URL and public ID are saved to
  `drivers/{uid}/profileImage` and `drivers/{uid}/cloudinaryPublicId`. Replacing
  an image does not delete the previous Cloudinary asset; deleting old assets
  requires a trusted server-side Cloudinary API secret.
- **My profile** also lets drivers edit their name, phone, birthday, TODA ID,
  and barangay/city/province. The registered Firebase email is displayed as
  read-only.
- Driver data is stored under its existing UID-keyed nodes:
  `earnings/{uid}`, `expenses/{uid}`, `fuelRecords/{uid}`, and
  `vehicles/{uid}`. Fuel log saves/edits update the fuel record and its linked
  Fuel expense atomically; deleting the fuel record removes that linked expense.
- Earnings store `startingPoint` and `destination` separately. Earnings and fuel
  tables support date and record-specific filters, vehicle lists can be filtered
  by fuel type, and expenses support text search, date, category, and amount
  range filters.
- **Reports** can generate daily, weekly, monthly, yearly, or custom-range
  summaries for earnings, expenses, or fuel logs and download the tabular report
  as a PDF. **Settings** saves the in-app notification preferences and the
  English/Filipino language preference under
  `userSettings/{uid}`. The selected language is applied across the application
  interface (the preference is available in driver Settings and the admin
  portal header). **Notifications** lists
  entries at `notifications/{uid}` and allows unread entries to be marked read.
  These preferences do not schedule reminders or send push notifications;
  those notification-generation features are not implemented yet.
- **About iTrackCycle** presents the project overview, mission, vision, and
  developer credits in the driver workspace.
- Adding, updating, or deleting a driver record, profile information, profile
  photo, or notification preference creates a corresponding in-app notification
  in the same atomic Realtime Database write as the change.
- Admin announcements are broadcast from the read-only `announcements` node.
  An active admin listed under `adminUsers/{uid}` with `role: "admin"` can add
  an entry in Firebase Console under `announcements/{announcementId}` with
  `title`, `message`, `createdAt` (Unix milliseconds), and optional
  `isPublished: true`. Signed-in drivers can read announcements, but only
  active admins can publish them. Each driver's read status is saved under
  `announcementReads/{uid}/{announcementId}`. Apply the updated
  `database.rules.json` before using announcements.
- Active admins are routed to a separate portal after sign-in. It provides
  dashboard totals and filterable driver, vehicle, earnings, expense, and fuel
  tables, driver and vehicle editing/deactivation, and an announcement composer.
  Admins can generate daily, weekly, monthly, yearly, or custom-range reports
  for selected drivers or all drivers, and download the tabular results as PDF.
  Cross-driver reads and management writes are restricted by database rules to
  active UIDs in `adminUsers`.
- Apply `database.rules.json` before using the app. It restricts private nodes
  to the signed-in UID and allows signed-in users to read, but not modify, TODA
  entries. Deploy with `firebase deploy --only database` after selecting the
  `itrackcycle` Firebase project, or paste the rules into the Firebase Console.
- Vehicle deletion is blocked while any earnings, expenses, or fuel records
  reference that vehicle. Fuel expenses are edited and deleted through Fuel Log
  to keep their paired records consistent.

`VITE_` variables are included in browser bundles. Firebase client configuration,
Cloudinary cloud names, and unsigned upload presets are public; do not put
Cloudinary API secrets in these variables.

## Development

Run `npm run dev` to start the development server. Run `npm run build` to
create a production build, or `npm run lint` to check the code.
