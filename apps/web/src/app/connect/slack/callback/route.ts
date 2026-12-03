import { callbackRoute } from "../../flow.ts";
import { slack } from "../flow.ts";

export const GET = callbackRoute(slack);
