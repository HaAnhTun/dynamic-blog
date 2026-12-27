package com.blog.sitecontent.schema;

import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.ElementType.METHOD;
import static java.lang.annotation.ElementType.PARAMETER;
import static java.lang.annotation.ElementType.TYPE_USE;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * A command of one or more lines, shown as text and copied as it is, never run: LF is the only control character, it holds no
 * invisible or text-direction character, it is not blank and has at most {@code max} code points. Required.
 */
@Documented
@Constraint(validatedBy = CommandText.Validator.class)
@Target({FIELD, METHOD, PARAMETER, TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface CommandText {

    String message() default "is not a valid command";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    int max() default Integer.MAX_VALUE;

    class Validator implements ConstraintValidator<CommandText, String> {

        private int max;

        @Override
        public void initialize(CommandText annotation) {
            this.max = annotation.max();
        }

        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return Violations.report(context, value == null ? "is required" : TextRules.commandProblem(value, max));
        }
    }
}
