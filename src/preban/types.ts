import * as v from "valibot";

export const PrebanAccountSchema = v.object({
	rowNum: v.number(),
	email: v.string(),
	password: v.string(),
	kanjiSei: v.string(),
	kanjiMei: v.string(),
	kanaSei: v.string(),
	kanaMei: v.string(),
	zip: v.string(),
	prefecture: v.string(),
	city: v.string(),
	address: v.string(),
	building: v.string(),
	phone: v.string(),
	phone2: v.string(),
	gender: v.string(),
	cardParts: v.tuple([v.string(), v.string(), v.string(), v.string()]),
	cardNumber: v.string(),
	cvv: v.string(),
	expMonth: v.string(),
	expYear: v.string(),
});

export type PrebanAccount = v.InferOutput<typeof PrebanAccountSchema>;
