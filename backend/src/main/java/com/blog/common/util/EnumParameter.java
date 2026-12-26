package com.blog.common.util;

import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import org.springframework.http.HttpStatus;

/**
 * Reads an enum that arrives as a query parameter. A controller may not name an entity type (ArchUnit), so it passes the
 * text on and the service that owns the type parses it here, with the answer Spring's own conversion gave: an empty value
 * means "not set", surrounding space is ignored, and anything that is not a constant of the type is a 400
 * {@code VALIDATION_ERROR} that names the parameter and never repeats the value.
 */
public final class EnumParameter {

    private EnumParameter() {}

    public static <E extends Enum<E>> E parse(Class<E> type, String name, String value) {
        if (value == null || value.isEmpty()) {
            return null;
        }
        try {
            return Enum.valueOf(type, value.trim());
        } catch (IllegalArgumentException e) {
            throw new ApiException(
                    ErrorCode.VALIDATION_ERROR, HttpStatus.BAD_REQUEST, "Invalid value for parameter '" + name + "'");
        }
    }
}
