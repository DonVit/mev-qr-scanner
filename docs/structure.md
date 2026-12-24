# Project Structure

```
app/                        # Expo Router — file-based routing
  (tabs)/                   # Tab navigator group
    _layout.tsx             # Tab bar configuration
    index.tsx               # Home tab
    explore.tsx             # Example second tab
  _layout.tsx               # Root layout (providers, fonts, splash)
  +not-found.tsx            # 404 fallback screen

assets/                     # Static assets (not imported via aliases)
  fonts/                    # Custom font files (.ttf / .otf)
  images/                   # App images and icons

components/                 # Reusable UI components
  ui/                       # Base design-system elements (Button, Input, Card…)
  [feature]/                # Feature-scoped components, e.g. components/auth/

hooks/                      # Custom React hooks
  useAppDispatch.ts         # Typed dispatch hook
  useAppSelector.ts         # Typed selector hook
  use[Feature].ts           # Feature-specific hooks

store/                      # Redux store
  index.ts                  # Store setup (configureStore, middleware, exports)
  slices/                   # Redux slices (createSlice)
    authSlice.ts
    uiSlice.ts
  api/                      # RTK Query API services (createApi)
    baseApi.ts              # Shared fetchBaseQuery + tags
    [domain]Api.ts          # e.g. userApi.ts, productsApi.ts

constants/                  # Static values shared across the app
  colors.ts                 # Design token re-exports (mirrors tailwind.config)
  config.ts                 # App-wide config (API base URL, feature flags)
  routes.ts                 # Typed route path constants

types/                      # TypeScript type and interface definitions
  api.ts                    # API response/request shapes
  models.ts                 # Domain model types
  navigation.ts             # Typed route params

utils/                      # Pure helper functions (no React, no side effects)
  format.ts
  validation.ts
  storage.ts                # Thin wrapper around expo-secure-store

tailwind.config.js          # NativeWind / Tailwind theme configuration
tsconfig.json               # TypeScript config (strict, path aliases)
app.json / app.config.ts    # Expo app configuration
```

## Path Aliases
Configure in `tsconfig.json` and `babel.config.js`:
```json
"paths": {
  "@components/*": ["./components/*"],
  "@hooks/*":      ["./hooks/*"],
  "@store/*":      ["./store/*"],
  "@constants/*":  ["./constants/*"],
  "@types/*":      ["./types/*"],
  "@utils/*":      ["./utils/*"]
}
```
Always import via alias, never with deep relative paths (`../../../`).

## Naming Conventions
| Artifact | Convention | Example |
|---|---|---|
| Components | PascalCase file + named export | `UserCard.tsx` |
| Hooks | camelCase, `use` prefix | `useAuthStatus.ts` |
| Slices | camelCase, `Slice` suffix | `authSlice.ts` |
| RTK Query APIs | camelCase, `Api` suffix | `userApi.ts` |
| Utilities | camelCase | `formatDate.ts` |
| Types / Interfaces | PascalCase | `UserProfile`, `ApiResponse<T>` |
| Screen files (Expo Router) | camelCase | `index.tsx`, `profile.tsx` |

## Component File Layout
```tsx
// 1. Imports
// 2. Types / Props interface
// 3. Component function (named export)
// 4. Styles (only if not using NativeWind)
```

## Slice File Layout
```ts
// 1. Imports
// 2. State interface
// 3. Initial state
// 4. createSlice (reducers + extra reducers)
// 5. Action exports
// 6. Selector exports
// 7. Default export: reducer
```
