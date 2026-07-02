# ADR 001: Big Screen Text Display

## Status

Accepted

## Context

The app needs a place where a user can paste arbitrary text and display it in a large, notebook-like presentation area. The user also needs an eye control that can hide or show the entire displayed text block.

## Decision

Build the feature as the primary React screen:

- A textarea accepts pasted text.
- A display stage renders the full text with preserved line breaks.
- An eye-shaped button toggles the whole display stage between visible text and a hidden state.
- A range control adjusts the display font size from 36px to 132px.

The app keeps state locally in React for now. No file storage, accounts, persistence, or remote sync are included.

## Consequences

This keeps the tool fast and simple for live use. The tradeoff is that pasted text is lost on refresh until persistence is intentionally added.

Future extensions can add local storage, fullscreen mode, mirrored presenter mode, or text presets without changing the core domain model.
