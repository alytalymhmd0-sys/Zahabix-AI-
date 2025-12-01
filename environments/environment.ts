// This file can be replaced during build by using the `fileReplacements` array.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,

  // ========================================================================
  // !! دليل مفاتيح الـ API !!
  //
  // 1. Gemini API Key:
  //    - The API key MUST be provided through the `process.env.API_KEY`
  //      environment variable. The Applet environment handles this securely.
  //    - لا تضع المفتاح هنا مباشرة.
  //
  // 2. Text-to-Speech (TTS) Service:
  //    - The currently integrated TTS service (leveraging Google's unofficial
  //      endpoint) does NOT require an API key.
  //
  // 3. Other Services:
  //    - If you add other services that require API keys, create a new
  //      property for them below (e.g., `anotherServiceApiKey: 'key'`).
  //      However, using environment variables is always the more secure practice.
  // ========================================================================
};
