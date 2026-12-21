import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import stylistic from "@stylistic/eslint-plugin"
import tseslint from "typescript-eslint"
import { defineConfig, globalIgnores } from "eslint/config"

// House style, shared by the app and the server. ESLint's own style rules are
// deprecated, so these come from ESLint Stylistic: https://eslint.style/
const houseStyle = {
  plugins: { "@stylistic": stylistic },
  rules: {
    // Double quotes, unless the string contains one. JSX attributes use
    // double quotes too, as HTML does.
    "@stylistic/quotes": ["error", "double", { avoidEscape: true }],
    "@stylistic/jsx-quotes": ["error", "prefer-double"],
    "@stylistic/semi": ["error", "never"],
    "no-restricted-imports": ["error", {
      patterns: [{
        // A relative import whose last part has no dot, like "./App".
        regex: "^\\.{1,2}/(.*/)?[^/.]+$",
        message: "Include the file extension, like ./App.tsx, so the file is easy to find.",
      }],
    }],
    "no-restricted-syntax": ["error", {
      // An effect whose function has no name, like useEffect(() => {...}).
      selector:
        "CallExpression[callee.name=/^use(Layout)?Effect$/] > " +
        ":matches(ArrowFunctionExpression, FunctionExpression[id=null]):first-child",
      message: "Name the effect after what it does, like useEffect(function holdWakeLock() {...}).",
    }],
  },
}

export default defineConfig([
  globalIgnores(["dist", "server/node_modules"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      houseStyle,
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}", "*.ts"],
    extends: [
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ["server/**/*.ts"],
    languageOptions: {
      globals: globals.node,
    },
  },
])
