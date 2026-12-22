import type { Metadata } from "next";
import { RouteStudio } from "./RouteStudio";

export const metadata: Metadata = {
  title: "Sectional route practice · Sector",
  description: "Draw a practice route on a VFR sectional and explain the choices you would review with an instructor.",
};

export default function RoutePage() {
  return <RouteStudio />;
}
