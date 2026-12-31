// 22a pricing.ts
// All prices and credit amounts live here. These are first guesses: change them after the beta, when you know your real costs.

// What each action costs, in credits.
export const COST = {
  plan: 2, // writing a plan (explainer, teacher or story)
  productPlan: 3, // planning from product photos
  picture: 2, // one scene picture or background
  pose: 3, // one new pose of a character
  characterOptions: 5, // drawing 3 options for a new character
  voiceScene: 1, // narration for one scene
  voiceLinesPerCredit: 3, // story lines: 1 credit for every 3 lines
  export: 5, // exporting the video
  productAnalysis: 4, // AI reads a product and writes its marketing profile
  assistantMessage: 1, // one question to the AI Marketing Assistant
  recommendations: 3, // a fresh list of recommended marketing videos
  strategy: 4, // a marketing strategy for one product
  script: 3, // writing a marketing script
  scriptRevise: 1, // rewriting a script or one part of it
  storyboard: 2, // turning an approved script into scenes
  walkthroughBase: 3, // the AI studies screenshots and plans a walkthrough
  walkthroughPerShot: 1, // plus this for every screenshot it looks at
  recordingBase: 4, // the AI watches sample pictures from a screen recording and suggests steps
  recordingPerThreeFrames: 1, // plus this for every 3 sample pictures
  graphic: 2, // the AI writes the words and chooses the design of a marketing graphic
  campaignPlan: 4, // the AI drafts a dated content calendar for a campaign
  social: 2, // the AI writes titles, descriptions and hashtags for several platforms at once
  graphicBackground: 3, // an AI-drawn background picture for a graphic
} as const;

export const voiceLinesCost = (lines: number) => Math.ceil(lines / COST.voiceLinesPerCredit);

// Roughly what one short finished video costs. Only used to explain plans to customers.
export const CREDITS_PER_SHORT_VIDEO = 40;

export const TRIAL_CREDITS = 40; // about one short video
export const TRIAL_DAYS = 30;

// Monthly plans. Credits expire at the end of each month.
export const PLANS = [
  {id: 'starter', name: 'Starter', priceUsd: 9, credits: 300},
  {id: 'creator', name: 'Creator', priceUsd: 19, credits: 800},
  {id: 'studio', name: 'Studio', priceUsd: 49, credits: 2500},
] as const;

// Extra credits you can buy at any time.
export const PACKS = [
  {id: 'pack-small', name: 'Small pack', priceUsd: 5, credits: 120},
  {id: 'pack-medium', name: 'Medium pack', priceUsd: 15, credits: 400},
  {id: 'pack-large', name: 'Large pack', priceUsd: 40, credits: 1200},
] as const;
export const PACK_VALID_DAYS = 365;
