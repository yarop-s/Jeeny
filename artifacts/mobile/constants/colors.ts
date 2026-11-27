/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    text: '#FFFFFF',
    tint: '#C6F932',
    background: '#1E0A3C',
    foreground: '#FFFFFF',
    card: '#FFFFFF',
    cardForeground: '#1E0A3C',
    primary: '#E6007E',
    primaryForeground: '#FFFFFF',
    secondary: '#2E1059',
    secondaryForeground: '#FFFFFF',
    muted: '#2E1059',
    mutedForeground: '#D7C4F2',
    accent: '#C6F932',
    accentForeground: '#1E0A3C',
    destructive: '#EF4444',
    destructiveForeground: '#FFFFFF',
    border: '#4C1D95',
    input: '#4C1D95',
    deepPurple: '#1E0A3C',
    surfacePurple: '#2E1059',
    borderPurple: '#4C1D95',
    magenta: '#E6007E',
    lime: '#C6F932',
    lavender: '#F3E8FF',
    eligible: '#10B981',
    warning: '#F59E0B',
    excluded: '#EF4444',
    white: '#FFFFFF',
    cyan: '#49D6D3',
    map: '#32165A',
    mapRoad: '#492A6E',
    mapLine: '#654982',
    mapLabel: '#F3E8FF',
    mapLabelSoft: '#BCA6D5',
  },
  radius: 18,
};

export default colors;
