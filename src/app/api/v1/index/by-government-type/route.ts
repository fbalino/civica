import {
  handleRetiredIndexGet,
  handleRetiredIndexOptions,
} from "@/lib/api/retired-index-route";

export async function GET(request: Request) {
  return handleRetiredIndexGet(request);
}

export async function OPTIONS() {
  return handleRetiredIndexOptions();
}
