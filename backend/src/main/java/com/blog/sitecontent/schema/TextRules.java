package com.blog.sitecontent.schema;

/** The plain-text rules shared by the text constraints. Messages never contain the value. */
final class TextRules {

    private TextRules() {}

    /** The reason a text is not acceptable, or null when it is. Null input is the caller's business. */
    static String problem(String value, int min, int max) {
        for (int i = 0; i < value.length(); i++) {
            if (Character.isISOControl(value.charAt(i))) {
                return "must not contain control characters";
            }
        }
        if (!value.isEmpty()
                && (Character.isWhitespace(value.charAt(0))
                        || Character.isSpaceChar(value.charAt(0))
                        || Character.isWhitespace(value.charAt(value.length() - 1))
                        || Character.isSpaceChar(value.charAt(value.length() - 1)))) {
            return "must not start or end with whitespace";
        }
        int length = value.codePointCount(0, value.length());
        if (length > max) {
            return "must be at most " + max + " characters long";
        }
        if (length < min) {
            return min == 1 ? "must not be empty" : "must be at least " + min + " characters long";
        }
        return null;
    }

    /**
     * The reason a command is not acceptable, or null: LF is the only control character allowed, no invisible or
     * text-direction character is, the text is not blank and its outer whitespace is kept, because a reader copies it as it is.
     */
    static String commandProblem(String value, int max) {
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (Character.isISOControl(c) && c != '\n') {
                return "must not contain control characters other than line breaks (LF)";
            }
            if (isHidden(c)) {
                return "must not contain invisible or text-direction characters";
            }
        }
        if (value.isBlank()) {
            return "must not be empty";
        }
        if (value.codePointCount(0, value.length()) > max) {
            return "must be at most " + max + " characters long";
        }
        return null;
    }

    /**
     * A character that a reader does not see, or that reorders what is around it, so that what is copied differs from what
     * is shown: soft hyphen, Arabic letter mark, zero width characters and direction marks, line and paragraph separators,
     * bidirectional embeddings, overrides and isolates, word joiner and byte order mark. The admin form has the same list
     * ({@code frontend/lib/hidden-characters.ts}).
     */
    private static boolean isHidden(char c) {
        return c == 0x00AD
                || c == 0x061C
                || (c >= 0x200B && c <= 0x200F)
                || (c >= 0x2028 && c <= 0x202E)
                || c == 0x2060
                || (c >= 0x2066 && c <= 0x2069)
                || c == 0xFEFF;
    }

    /** The reason a Markdown document is not acceptable, or null: only line breaks and tabs are allowed as control characters. */
    static String documentProblem(String value, int max) {
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (Character.isISOControl(c) && c != '\n' && c != '\r' && c != '\t') {
                return "must not contain control characters";
            }
        }
        if (value.codePointCount(0, value.length()) > max) {
            return "must be at most " + max + " characters long";
        }
        return null;
    }
}
