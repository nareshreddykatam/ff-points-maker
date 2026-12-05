export const recognitionEnabled =
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_FF_RECOGNITION_DEV === "1";
