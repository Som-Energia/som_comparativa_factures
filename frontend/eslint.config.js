import baseConfig from "@somenergia/frontend-config/eslint"

export default [
  ...baseConfig,
  {
    files: ["src/**/*.{js,jsx}"],
    rules: {
      "react/no-unescaped-entities": "off",
    },
    languageOptions: {
      globals: {
        __APP_VERSION__: "readonly",
      },
    },
  },
]
