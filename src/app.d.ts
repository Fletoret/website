// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    interface Platform {
      env?: {
        /** Seeds the daily word games in /lojra; keeps answers unpredictable. */
        LOJRA_SECRET?: string;
      };
    }
  }
}

export {};
