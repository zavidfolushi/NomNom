import type { z } from "zod";

import type { foodParseResultSchema } from "./food-parser.schema.js";

export type FoodParseResult = z.infer<typeof foodParseResultSchema>;

export type ParseFoodFromPhotoInput = {
  imageUrl: string;
  caption?: string;
};
