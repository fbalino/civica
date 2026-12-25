"use client";

/*
 * The kit figures of this page, behind a client boundary. The server still
 * draws them into the HTML; the copy of the page that React receives beside it
 * then holds the figures of the states and not every tick a second time.
 */
export { StripDistribution } from "@/components/charts/distribution";
