export const VALID_PLATFORMS = [
    "twitter",
    "linkedin",
    "facebook",
    "instagram",
    "facebook_page",
    "linkedin_page",
    "instagram_business",
] as const;

export type Platform = (typeof VALID_PLATFORMS)[number];

export function isValidPlatform(value: string): value is Platform {
    return (VALID_PLATFORMS as readonly string[]).includes(value);
}
