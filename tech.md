# Tech Stack

## Core
- **React Native** — cross-platform mobile framework
- **Expo SDK** (latest stable) — managed workflow; use Expo modules over bare RN equivalents
- **TypeScript** — strict mode enabled (`"strict": true` in tsconfig)

## Navigation
- **Expo Router v4** — file-based routing under `app/`
- Use typed routes (`expo-router` exports `Href`, `useLocalSearchParams`, etc.)
- Layouts via `_layout.tsx`; group routes with `(group)/` folders

## State Management
- **Redux Toolkit (RTK)** — all global state lives in the Redux store
  - Define state with `createSlice`
  - Side effects via `createAsyncThunk` or middleware
  - Selectors co-located in slice files
- **RTK Query** — all remote data fetching and caching
  - Define APIs with `createApi` / `fetchBaseQuery`
  - One API service per backend domain
  - Use generated hooks (`useGetXQuery`, `usePostXMutation`) in components
- Local/ephemeral UI state stays in component `useState` — do not over-centralize

## Styling
- **NativeWind v4** — Tailwind CSS utility classes via the `className` prop
- Use `tailwind.config.js` for theme tokens (colors, spacing, fonts)
- Avoid inline `StyleSheet.create` unless animating or when NativeWind is insufficient
- Dark mode via NativeWind's `dark:` variants + system color scheme

## Forms
- **React Hook Form** — form state and validation
- **Zod** — schema validation; integrate with `@hookform/resolvers/zod`

## Utilities
- **date-fns** — date formatting and manipulation
- **expo-secure-store** — storing sensitive values (tokens, keys)
- **expo-constants** — environment config access

## Testing
- **Jest** + **React Native Testing Library** — unit and component tests
- Test files co-located: `ComponentName.test.tsx` next to the component

## Linting & Formatting
- **ESLint** with `eslint-config-expo`
- **Prettier** — formatting enforced via pre-commit or CI
- No unused imports; enforce with ESLint rule

## Key Conventions
- Prefer named exports over default exports for components
- All async operations go through RTK Query or `createAsyncThunk` — no raw `fetch` in components
- Never commit secrets; use `.env` + `expo-constants` for environment values
- TypeScript `any` is banned; use `unknown` and narrow explicitly
