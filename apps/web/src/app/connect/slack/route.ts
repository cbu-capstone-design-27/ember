import { startRoute } from "../flow.ts";
import { slack } from "./flow.ts";

export const GET = startRoute(slack);
