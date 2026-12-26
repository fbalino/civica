import type { Metadata } from "next";
import ApplyClient from "./ApplyClient";
import { withOg } from "@/lib/og";
import "@/app/styles/routes/forms.css";

export const metadata: Metadata = {
  title: "Apply to the Advisory Board",
  description:
    "Submit a private expression of interest for the Civica Atlas advisory board across its five charter areas. Submission does not confer membership or endorsement.",
  alternates: {
    canonical: "https://civicaatlas.org/about/advisory-board/apply",
  },
  openGraph: withOg({
    title: "Apply to the Advisory Board · Civica Atlas",
    description:
      "Submit a private expression of interest for the Civica Atlas advisory board across its five charter areas. Submission does not confer membership or endorsement.",
    url: "https://civicaatlas.org/about/advisory-board/apply",
  }),
};

export default function AdvisoryBoardApplyPage() {
  return <ApplyClient />;
}
