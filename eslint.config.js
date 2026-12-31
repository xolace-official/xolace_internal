const expoConfig = require("eslint-config-expo/flat");
const prettierRecommended = require("eslint-plugin-prettier/recommended");
const convexPlugin = require("@convex-dev/eslint-plugin");

// Loaded via require(), the Convex plugin exposes its legacy (eslintrc) config;
// reuse its recommended rule set in a flat-config block.
const convexRecommended = convexPlugin.configs.recommended;
const convexRules = Array.isArray(convexRecommended)
  ? convexRecommended[0].rules
  : convexRecommended.overrides[0].rules;

module.exports = [
  ...expoConfig,
  prettierRecommended,
  {
    files: ["convex/**/*.ts"],
    plugins: { "@convex-dev": convexPlugin },
    rules: convexRules,
  },
  {
    // auth.config.ts reads the built-in CONVEX_SITE_URL; tests set Convex Auth's env vars.
    files: ["convex/auth.config.ts", "convex/test.setup.ts", "convex/**/*.test.ts"],
    rules: { "@convex-dev/no-process-env": "off" },
  },
  {
    // One colour scheme: a screen asks for a role (primary, danger…) from src/global.css, by class
    // or usePageColors. Only the theme and the drawn scenes (settings, the holo card) hold colours.
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/components/ui/theme.ts",
      "src/components/settings/{crs-*.ts,ClayRelightSettings.tsx}",
      "src/components/task/holo-card.tsx",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i]",
          message:
            "Use a colour from the theme (usePageColors, or a class), not a hex of your own.",
        },
      ],
    },
  },
  {
    ignores: [
      "dist/*",
      ".expo/*",
      "node_modules/*",
      "expo-env.d.ts",
      "uniwind-types.d.ts",
      "convex/_generated/*",
      "src/components/chat/pdf-page.ts",
      "src/components/chat/office-page.ts",
    ],
  },
];
