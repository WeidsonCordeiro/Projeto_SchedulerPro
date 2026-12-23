import axios from "axios";
import { env } from "../config/env";

export const platformClient = axios.create({
  baseURL: env.apiUrl,
  withCredentials: true,
});
