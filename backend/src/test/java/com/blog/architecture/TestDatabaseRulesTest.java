package com.blog.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.blog.support.AbstractIntegrationTest;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import org.springframework.test.context.DynamicPropertyRegistry;

/** A rule for the test code itself. */
@AnalyzeClasses(packages = "com.blog", importOptions = ImportOption.OnlyIncludeTests.class)
class TestDatabaseRulesTest {

    @ArchTest
    static final ArchRule A_CLASS_WITH_ITS_OWN_DATABASE_DOES_NOT_EXTEND_THE_SHARED_BASE = noClasses()
            .that()
            .areAssignableTo(AbstractIntegrationTest.class)
            .should()
            .callMethod(AbstractIntegrationTest.class, "useFreshDatabase", DynamicPropertyRegistry.class, String.class)
            .because("the @ServiceConnection of AbstractIntegrationTest wins over spring.datasource.*, so the class"
                    + " would silently run on the shared database and depend on the order of the test classes");
}
