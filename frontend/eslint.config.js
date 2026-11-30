import baseConfig from "@somenergia/frontend-config/eslint"

export default [
  ...baseConfig,
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: {
      globals: {
        __APP_VERSION__: "readonly",
      },
    },
  },
]
