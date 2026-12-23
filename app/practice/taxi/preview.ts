// Only opt-in review builds should expose the exercise before instructor review.
export const taxiPreview = process.env.SECTOR_TAXI_PREVIEW === "1";
