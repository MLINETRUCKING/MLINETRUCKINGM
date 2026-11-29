import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Shows or hides the "Read fields from scan" buttons. */
export const RATECON_SCAN_ENABLED = false;

export type RateConFields = {
  brokerLoadNumber: string;
  brokerName: string;
  brokerMc: string;
  rate: number | null;
  miles: number | null;
};

/**
 * Reads a scanned rate confirmation (image) and pulls out the broker load
 * number, the rate and the miles. Returns blanks for anything it can't find.
 */
export const parseRateCon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { dataUrl: string; mimeType?: string }) => {
    if (!input?.dataUrl?.startsWith("data:")) {
      throw new Error("Attach the rate confirmation first.");
    }
    const mime = input.mimeType || input.dataUrl.slice(5, input.dataUrl.indexOf(";"));
    if (!mime.startsWith("image/")) {
      throw new Error(
        "Reading works on a photo or scan image (JPG or PNG). Save the rate con as an image and attach it again.",
      );
    }
    return { dataUrl: input.dataUrl };
  })
  .handler(async (): Promise<RateConFields> => {
    // Automatic reading was powered by Lovable's AI gateway and is turned off.
    // To bring it back, call an AI provider here and set RATECON_SCAN_ENABLED to true.
    throw new Error("Reading scans is turned off. Enter the fields by hand.");
  });
