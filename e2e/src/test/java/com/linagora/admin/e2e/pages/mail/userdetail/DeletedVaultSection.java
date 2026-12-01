package com.linagora.admin.e2e.pages.mail.userdetail;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import java.util.regex.Pattern;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.options.AriaRole;

/** The "Deleted Message Vault" section of a user detail page. */
public class DeletedVaultSection {
    private final MailUserDetailPage detail;

    DeletedVaultSection(MailUserDetailPage detail) {
        this.detail = detail;
    }

    public DeletedVaultSection open() {
        detail.sectionToggle("Deleted Message Vault").click();
        assertThat(searchButton()).isVisible();
        return this;
    }

    public CriteriaBuilder criteria() {
        return new CriteriaBuilder(detail.page(), detail.main());
    }

    public Locator searchButton() {
        return detail.button("Search");
    }

    /** The "Restore" button of the criteria (each result row has its own "Restore message ..." action). */
    public Locator restoreButton() {
        return detail.button("Restore");
    }

    /** The per row {@code Restore message "<subject>"} action of the result showing {@code subject}. */
    public Locator restoreRow(String subject) {
        return detail.button("Restore message \"" + subject + "\"");
    }

    public Locator found() {
        return detail.main().getByText(Pattern.compile("^\\d+ messages? found"));
    }

    public Locator table() {
        return detail.main().getByRole(AriaRole.TABLE);
    }
}
