package com.blog.common.util;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.blog.common.exception.ApiException;
import com.blog.common.exception.ErrorCode;
import org.junit.jupiter.api.Test;

class EnumParameterTest {

    private enum Colour {
        RED,
        GREEN
    }

    @Test
    void reads_a_constant_and_treats_a_missing_or_empty_value_as_not_set() {
        assertThat(EnumParameter.parse(Colour.class, "colour", "GREEN")).isEqualTo(Colour.GREEN);
        assertThat(EnumParameter.parse(Colour.class, "colour", " RED ")).isEqualTo(Colour.RED);
        assertThat(EnumParameter.parse(Colour.class, "colour", null)).isNull();
        assertThat(EnumParameter.parse(Colour.class, "colour", "")).isNull();
    }

    @Test
    void anything_else_is_a_400_that_names_the_parameter_and_not_the_value() {
        for (String value : new String[] {"BLUE", "red", " ", "RED,GREEN"}) {
            assertThatThrownBy(() -> EnumParameter.parse(Colour.class, "colour", value))
                    .as(value)
                    .isInstanceOfSatisfying(ApiException.class, e -> {
                        assertThat(e.getStatus().value()).isEqualTo(400);
                        assertThat(e.getCode()).isEqualTo(ErrorCode.VALIDATION_ERROR);
                        assertThat(e.getMessage()).isEqualTo("Invalid value for parameter 'colour'");
                    });
        }
    }
}
