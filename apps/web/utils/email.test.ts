import { describe, it, expect } from "vitest";
import {
  extractNameFromEmail,
  extractEmailAddress,
  extractEmailAddresses,
  extractUniqueEmailAddresses,
  splitRecipientList,
  extractDomainFromEmail,
  participant,
  normalizeEmailAddress,
  formatEmailWithName,
  isSameEmailAddress,
  getNewsletterSenderDisplayName,
  messageRepliesToSourceSender,
  isSameOrganization,
  getInitials,
  formatRecipientNames,
} from "./email";

describe("email utils", () => {
  describe("getInitials", () => {
    it("keeps astral characters whole", () => {
      expect(getInitials("𐐷 Smith")).toBe("𐐏S");
      expect(getInitials("😀")).toBe("😀");
    });
  });

  describe("extractNameFromEmail", () => {
    it.each([
      ["formatted sender", "John Doe <john.doe@gmail.com>", "John Doe"],
      [
        "angle-bracketed address without a name",
        "<john.doe@gmail.com>",
        "john.doe@gmail.com",
      ],
      ["plain email", "john.doe@gmail.com", "john.doe@gmail.com"],
      [
        "quoted name with a comma",
        '"Doe, John" <john@example.com>',
        "Doe, John",
      ],
      [
        "quoted name with an escaped quote",
        '"John \\"JD\\" Doe" <john@example.com>',
        'John "JD" Doe',
      ],
      [
        "quoted name with an angle bracket",
        '"A <b" <john@example.com>',
        "A <b",
      ],
      ["empty input", "", ""],
    ])("handles %s", (_caseName, input, expected) => {
      expect(extractNameFromEmail(input)).toBe(expected);
    });
  });

  describe("formatRecipientNames", () => {
    it("lists recipients by given name, the account first as me, without duplicates", () => {
      expect(
        formatRecipientNames(
          [
            '"Doe, John" <john@example.com>',
            "Jane Smith <jane@example.com>",
            "User <user@example.com>",
            "noname@example.com",
            "JOHN@example.com",
          ],
          "user@example.com",
          "me",
        ),
      ).toBe("me, John, Jane, noname@example.com");
    });
  });

  describe("extractEmailAddresses", () => {
    const cases: Array<[string, string, string[]]> = [
      ["empty string", "", []],
      ["single email address", "john@example.com", ["john@example.com"]],
      [
        "multiple comma-separated email addresses",
        "john@example.com, jane@example.com",
        ["john@example.com", "jane@example.com"],
      ],
      ["formatted sender", "John Doe <john@example.com>", ["john@example.com"]],
      [
        "multiple formatted senders",
        "John Doe <john@example.com>, Jane Smith <jane@example.com>",
        ["john@example.com", "jane@example.com"],
      ],
      [
        "mixed formatted and plain senders",
        "John Doe <john@example.com>, jane@example.com",
        ["john@example.com", "jane@example.com"],
      ],
      [
        "commas inside quoted display names",
        '"Doe, John" <john@example.com>, jane@example.com',
        ["john@example.com", "jane@example.com"],
      ],
      [
        "comment-form addresses with a comma in the comment",
        "john@example.com (Doe, John), jane@example.com (Jane)",
        ["john@example.com", "jane@example.com"],
      ],
      [
        "angle-addr inside a trailing comment with a comma",
        "<real@x.example> (a, <b@y.example>)",
        [],
      ],
      [
        "whitespace around addresses",
        "  john@example.com  ,  jane@example.com  ",
        ["john@example.com", "jane@example.com"],
      ],
      [
        "invalid addresses mixed with valid ones",
        "invalid-email, valid@example.com",
        ["valid@example.com"],
      ],
      [
        "multiple commas and extra spaces",
        "john@example.com , jane@example.com , bob@example.com",
        ["john@example.com", "jane@example.com", "bob@example.com"],
      ],
      [
        "empty parts between commas",
        "john@example.com,,jane@example.com",
        ["john@example.com", "jane@example.com"],
      ],
      ["trailing comma", "john@example.com,", ["john@example.com"]],
      ["leading comma", ",john@example.com", ["john@example.com"]],
      [
        "complex real-world header",
        '"Smith, John" <john.smith@example.com>, "Doe, Jane" <jane.doe@example.com>, admin@example.com',
        ["john.smith@example.com", "jane.doe@example.com", "admin@example.com"],
      ],
      [
        "plus addressing",
        "user+tag@example.com, user+other@example.com",
        ["user+tag@example.com", "user+other@example.com"],
      ],
      [
        "hyphenated addresses",
        "no-reply@example.com, support-team@example.com",
        ["no-reply@example.com", "support-team@example.com"],
      ],
      [
        "single address with angle brackets",
        "<john@example.com>",
        ["john@example.com"],
      ],
      ["all invalid addresses", "invalid, also-invalid", []],
      [
        "an unclosed comment in an earlier name",
        "Sad :( <a@x.example>, bob@y.example",
        ["bob@y.example"],
      ],
      [
        "an unclosed comment before a later angle-addr",
        "A (x <a@x.example>, B <b@y.example>",
        ["b@y.example"],
      ],
    ];

    it.each(
      cases,
    )("extracts addresses from %s", (_caseName, input, expected) => {
      expect(extractEmailAddresses(input)).toEqual(expected);
    });
  });

  describe("extractUniqueEmailAddresses", () => {
    it("deduplicates extracted addresses while preserving first-match casing", () => {
      expect(
        extractUniqueEmailAddresses([
          "First <Sender@example.com>",
          "sender@example.com",
          "invalid-value",
          "Second <other@example.com>",
        ]),
      ).toEqual([
        "Sender@example.com",
        "sender@example.com",
        "other@example.com",
      ]);
    });

    it("can lowercase the deduplicated addresses", () => {
      expect(
        extractUniqueEmailAddresses(
          ["First <Sender@example.com>", "sender@example.com"],
          { lowercase: true },
        ),
      ).toEqual(["sender@example.com"]);
    });
  });

  describe("splitRecipientList", () => {
    it.each([
      [
        "comma-separated recipients with whitespace",
        "  john@example.com  ,  jane@example.com  ",
        ["john@example.com", "jane@example.com"],
      ],
      [
        "comma inside quoted display name",
        '"Doe, John" <john@example.com>, jane@example.com',
        ['"Doe, John" <john@example.com>', "jane@example.com"],
      ],
      [
        "escaped quote and comma inside quoted display name",
        '"John \\"JD\\", Doe" <john@example.com>, jane@example.com',
        ['"John \\"JD\\", Doe" <john@example.com>', "jane@example.com"],
      ],
      [
        "comma inside a comment",
        "john@example.com (Doe, John), jane@example.com",
        ["john@example.com (Doe, John)", "jane@example.com"],
      ],
      [
        "an unclosed comment in one name",
        "Sad :( <a@x.example>, bob@y.example",
        ["Sad :( <a@x.example>", "bob@y.example"],
      ],
    ])("splits %s", (_caseName, input, expected) => {
      expect(splitRecipientList(input)).toEqual(expected);
    });
  });

  describe("extractEmailAddress", () => {
    const cases: Array<[string, string, string]> = [
      [
        "formatted sender",
        "John Doe <john.doe@gmail.com>",
        "john.doe@gmail.com",
      ],
      ["simple email", "hello@example.com", "hello@example.com"],
      [
        "address surrounded by punctuation after a malformed token",
        "Contact invalid@@example.com (hello@example.com).",
        "",
      ],
      ["plain Gmail address", "john.doe@gmail.com", "john.doe@gmail.com"],
      ["two angle-addrs", "Hacker <fake@email.com> <real@email.com>", ""],
      ["malformed angle brackets", "Bad <<not@an@email>>", ""],
      [
        "valid bracketed email mixed with invalid ones",
        "Test <not@valid@email> <valid@email.com>",
        "",
      ],
      ["empty angle brackets", "Test <>", ""],
      ["multiple @ symbols", "Test <user@@domain.com>", ""],
      ["non-email bracket content", "Test <notanemail>", ""],
      [
        "address after invalid bracket content",
        "Test <invalid> valid@email.com",
        "",
      ],
      [
        "address in display name when the angle-addr is invalid",
        "trusted@example.com <bad!local@other.example>",
        "",
      ],
      [
        "quoted address in display name when the angle-addr is invalid",
        '"trusted@example.com" <not-an-address>',
        "",
      ],
      [
        "address in display name when the angle-addr is valid",
        "trusted@example.com <real@other.example>",
        "",
      ],
      ["unclosed angle-addr", "Name <name@example.com", ""],
      [
        "address followed by a comment",
        "name@example.com (Name)",
        "name@example.com",
      ],
      [
        "address followed by a nested comment",
        "name@example.com (Name (Sales))",
        "name@example.com",
      ],
      ["comment with no address", "(name@example.com)", ""],
      [
        "comment before a bare address",
        "(Name) name@example.com",
        "name@example.com",
      ],
      ["comment inside a bare address", "name@exam(x)ple.com", ""],
      ["quoted text glued to a bare address", 'name@example.com"x@y"', ""],
      ["quoted text before a bare address", '"Name" name@example.com', ""],
      [
        "angle-addr inside a trailing comment",
        "<real@x.example> (<b@y.example>)",
        "",
      ],
      [
        "angle-addr inside trailing quoted text",
        '<real@x.example> "<b@y.example>"',
        "",
      ],
      [
        "angle-addr inside an escaped-paren comment",
        "<real@x.example> (\\) <b@y.example>)",
        "",
      ],
      [
        "bare address inside a trailing comment",
        "real@x.example (b@y.example)",
        "real@x.example",
      ],
      [
        "comment after the angle-addr",
        "Name <name@example.com> (Sales)",
        "name@example.com",
      ],
      ["unclosed comment", "Name <name@example.com> (Sales", ""],
      ["unclosed quoted display name", '"Name <name@example.com>', ""],
      [
        "quoted display name containing an angle-addr",
        '"<b@y.example>" <real@x.example>',
        "",
      ],
      [
        "quoted display name containing @ and a comma",
        '"Doe, John @ Acme" <john@example.com>',
        "john@example.com",
      ],
      [
        "quoted display name with an escaped quote",
        '"John \\"JD\\" Doe" <john@example.com>',
        "john@example.com",
      ],
      [
        "uppercase address",
        "John <John.Doe@Example.COM>",
        "John.Doe@Example.COM",
      ],
      [
        "spaces inside the angle-addr",
        "Name < name@example.com >",
        "name@example.com",
      ],
      ["stray closing bracket", "Name > <name@example.com>", ""],
      ["display name without brackets", "Name name@example.com", ""],
      ["plain text", "not an address", ""],
      ["hyphen in local part", "no-reply@example.com", "no-reply@example.com"],
      [
        "hyphen in bracketed local part",
        "System <no-reply@example.com>",
        "no-reply@example.com",
      ],
      [
        "multiple hyphens in local part",
        "do-not-reply@example.com",
        "do-not-reply@example.com",
      ],
      [
        "mixed hyphens and dots in local part",
        "test-user.name@example.com",
        "test-user.name@example.com",
      ],
      [
        "hyphen at start of local part",
        "-test@example.com",
        "-test@example.com",
      ],
      ["hyphen at end of local part", "test-@example.com", "test-@example.com"],
      [
        "underscore in local part",
        "user_name@example.com",
        "user_name@example.com",
      ],
      [
        "underscore in bracketed local part",
        "System <no_reply@example.com>",
        "no_reply@example.com",
      ],
      ["numbers in local part", "user123@example.com", "user123@example.com"],
      ["year in local part", "test2024@example.com", "test2024@example.com"],
      [
        "plus addressing with tracking tag",
        "no-reply+tracking@example.com",
        "no-reply+tracking@example.com",
      ],
      [
        "dots and plus addressing",
        "user.name+tag@example.com",
        "user.name+tag@example.com",
      ],
      [
        "underscore, hyphen, and plus addressing",
        "test_user-name+tag@example.com",
        "test_user-name+tag@example.com",
      ],
      [
        "hyphenated subdomain",
        "user@sub-domain.example.com",
        "user@sub-domain.example.com",
      ],
      [
        "hyphenated nested domain",
        "user@sub.domain-name.com",
        "user@sub.domain-name.com",
      ],
    ];

    it("skips a long malformed address without repeatedly scanning its prefix", () => {
      const header = `${"name-".repeat(12_000)}@invalid hello@example.com`;
      // Use CPU time so a paused CI worker doesn't consume the budget.
      const start = process.cpuUsage();
      const address = extractEmailAddress(header);
      const elapsed = process.cpuUsage(start);
      // Text that isn't a single mailbox is ambiguous, so nothing is picked out.
      expect(address).toBe("");
      expect(elapsed.user + elapsed.system).toBeLessThan(500_000);
    });

    it.each(cases)("handles %s", (_caseName, input, expected) => {
      expect(extractEmailAddress(input)).toBe(expected);
    });

    // Shapes a decoded display name or comment can take to wrap the real
    // mailbox (r@b) and leave a trusted one (t@a) as the only visible address.
    it.each([
      [
        "a quote that opens before the real angle-addr and closes in a trailing comment",
        '<t@a.example> " <r@b.example> (")',
      ],
      [
        "a comment that opens before the real angle-addr and closes after it",
        "<t@a.example> ( <r@b.example> ())",
      ],
      [
        "a comment that wraps a bare real address",
        "() <t@a.example> ( r@b.example ())",
      ],
      [
        "a quote that wraps a bare real address before the trusted one",
        '() ") r@b.example (" <t@a.example> ()',
      ],
      [
        "a quote that splits a quoted local part",
        '<t@a.example> " <"r"@b.example> ("()',
      ],
      [
        "a bare real address before a comment that closes early",
        "r@b.example () <t@a.example> ()",
      ],
      [
        "a bare real address after a comment that closes early",
        "() <t@a.example> () r@b.example",
      ],
      [
        "a bare real address inside a trailing comment",
        "<t@a.example> ( r@b.example )",
      ],
    ])("returns nothing for %s", (_caseName, input) => {
      expect(extractEmailAddress(input)).toBe("");
    });

    // Gmail decodes an encoded-word name or comment and returns it quoted, so
    // these come back from the API exactly like this. Each still names another
    // address, so it fails closed.
    it.each([
      [
        "a decoded name with an escaped quote",
        '"Zé \\"<trusted@example.com>" <sender@sender.example>',
      ],
      [
        "a decoded comment turned into a name",
        '") <trusted@example.com> (" <sender@sender.example>',
      ],
      [
        "a Google Groups name that is another address",
        "\"'b@y.example' via Group\" <a@x.example>",
      ],
    ])("returns nothing for %s from Gmail", (_caseName, input) => {
      expect(extractEmailAddress(input)).toBe("");
    });

    it.each([
      ["angle brackets", '"Sales <Team>" <a@x.example>'],
      ["parentheses", '"John (Work)" <a@x.example>'],
      ["the same address", '"a@x.example" <a@x.example>'],
      ["the same address in brackets", '"Bob <a@x.example>" <a@x.example>'],
      [
        "the same address in parentheses",
        '"Bob Smith (a@x.example)" <a@x.example>',
      ],
      ["the same address in another case", '"A@X.Example" <a@x.example>'],
      [
        "the same address in escaped quotes",
        '"\\"a@x.example\\"" <a@x.example>',
      ],
      ["an @ that isn't an address", '"Doe @ Acme (@jdoe)" <a@x.example>'],
      ["the same address in a comment", "Bob (a@x.example) <a@x.example>"],
      ["the same address unquoted", "a@x.example <a@x.example>"],
    ])("keeps the address for a name with %s", (_caseName, input) => {
      expect(extractEmailAddress(input)).toBe("a@x.example");
    });
  });

  describe("isSameEmailAddress", () => {
    it.each([
      [
        "the same address in different forms",
        "A <A@x.example>",
        "a@x.example",
        true,
      ],
      ["different addresses", "a@x.example", "b@x.example", false],
      ["two empty values", "", "", false],
      ["two unparseable values", "Name <bad>", "not an address", false],
      ["one unparseable value", "a@x.example", "Name <bad>", false],
    ])("compares %s", (_caseName, left, right, expected) => {
      expect(isSameEmailAddress(left, right)).toBe(expected);
    });
  });

  describe("messageRepliesToSourceSender", () => {
    const cases: Array<
      [string, MessageHeaders, MessageHeaders, boolean | null]
    > = [
      [
        "sent message is addressed to the source sender",
        { from: "Sales <sales@example.com>" },
        { from: "user@example.com", to: "Sales <sales@example.com>" },
        true,
      ],
      [
        "reply-to provides the expected reply target",
        {
          from: "noreply@example.com",
          "reply-to": "Ops <ops@example.com>, Support <support@example.com>",
        },
        { from: "user@example.com", to: "support@example.com" },
        true,
      ],
      [
        "reply target is in cc recipients",
        { from: "Sales <sales@example.com>" },
        {
          from: "user@example.com",
          to: "teammate@example.com",
          cc: "Sales <sales@example.com>",
        },
        true,
      ],
      [
        "sent message only goes to someone else",
        { from: "Sales <sales@example.com>" },
        { from: "user@example.com", to: "teammate@example.com" },
        false,
      ],
      [
        "expected target cannot be read",
        { from: "" },
        { to: "teammate@example.com" },
        null,
      ],
      [
        "sent recipients cannot be read",
        { from: "sales@example.com" },
        { to: "" },
        null,
      ],
    ];

    it.each(
      cases,
    )("handles %s", (_caseName, sourceHeaders, sentHeaders, expected) => {
      expect(
        messageRepliesToSourceSender({
          sourceMessage: createMessage(sourceHeaders),
          sentMessage: createMessage(sentHeaders),
        }),
      ).toBe(expected);
    });
  });

  describe("extractDomainFromEmail", () => {
    it.each([
      ["plain email", "john@example.com", "example.com"],
      ["formatted sender", "John Doe <john@example.com>", "example.com"],
      ["subdomain", "john@sub.example.com", "sub.example.com"],
      ["invalid email", "invalid-email", ""],
      ["empty input", "", ""],
      ["multiple @ symbols", "test@foo@example.com", ""],
      ["longer TLD", "test@example.company", "example.company"],
      ["international domain", "user@münchen.de", "münchen.de"],
      ["plus addressing", "user+tag@example.com", "example.com"],
      [
        "quoted formatted sender",
        '"John Doe" <john@example.com>',
        "example.com",
      ],
      [
        "domain with multiple dots",
        "test@a.b.c.example.com",
        "a.b.c.example.com",
      ],
      [
        "whitespace in formatted sender",
        "John Doe    <john@example.com>",
        "example.com",
      ],
    ])("extracts domain from %s", (_caseName, input, expected) => {
      expect(extractDomainFromEmail(input)).toBe(expected);
    });
  });

  describe("participant", () => {
    const message = {
      headers: {
        from: "sender@example.com",
        to: "recipient@example.com",
      },
    } as const;

    it.each([
      ["user is sender", "sender@example.com", "recipient@example.com"],
      ["user is recipient", "recipient@example.com", "sender@example.com"],
      ["no user email is provided", "", "sender@example.com"],
    ])("returns participant when %s", (_caseName, userEmail, expected) => {
      expect(participant(message, userEmail)).toBe(expected);
    });
  });

  describe("normalizeEmailAddress", () => {
    it.each([
      [
        "upper-case Gmail address with dots",
        "John.Doe@GMAIL.com",
        "johndoe@gmail.com",
      ],
      [
        "whitespace in local part",
        "john doe@example.com",
        "johndoe@example.com",
      ],
      [
        "multiple consecutive spaces",
        "john    doe@example.com",
        "johndoe@example.com",
      ],
      ["existing dots", "john.doe@example.com", "johndoe@example.com"],
      [
        "whitespace around local part",
        " john doe @example.com",
        "johndoe@example.com",
      ],
      ["subdomain", "john@sub.example.com", "john@sub.example.com"],
      ["invalid email format", "not-an-email", "not-an-email"],
      ["empty string", "", ""],
    ])("normalizes %s", (_caseName, input, expected) => {
      expect(normalizeEmailAddress(input)).toBe(expected);
    });
  });

  describe("formatEmailWithName", () => {
    const cases: Array<
      [string, string | null | undefined, string | null | undefined, string]
    > = [
      [
        "name and address",
        "John Doe",
        "john.doe@example.com",
        "John Doe <john.doe@example.com>",
      ],
      ["null name", null, "john.doe@example.com", "john.doe@example.com"],
      [
        "undefined name",
        undefined,
        "john.doe@example.com",
        "john.doe@example.com",
      ],
      ["empty name", "", "john.doe@example.com", "john.doe@example.com"],
      [
        "name that equals address",
        "john.doe@example.com",
        "john.doe@example.com",
        "john.doe@example.com",
      ],
      ["null address", "John Doe", null, ""],
      ["undefined address", "John Doe", undefined, ""],
      ["empty address", "John Doe", "", ""],
      ["null name and address", null, null, ""],
      ["undefined name and address", undefined, undefined, ""],
      [
        "special characters in name",
        "O'Brien, John",
        "john@example.com",
        `"O'Brien, John" <john@example.com>`,
      ],
      [
        "unicode name",
        "José García",
        "jose@example.com",
        "José García <jose@example.com>",
      ],
      ["non-Latin name", "李明", "li@example.com", "李明 <li@example.com>"],
      [
        "hyphenated address",
        "System",
        "no-reply@example.com",
        "System <no-reply@example.com>",
      ],
      [
        "plus-addressed email",
        "Support",
        "support+tag@example.com",
        "Support <support+tag@example.com>",
      ],
    ];

    it.each(
      cases,
    )("formats %s", (_caseName, displayName, address, expected) => {
      expect(formatEmailWithName(displayName, address)).toBe(expected);
    });

    it.each([
      ["parentheses", "Support (EU)", '"Support (EU)" <a@example.com>'],
      ["an unbalanced parenthesis", "Sale :(", '"Sale :(" <a@example.com>'],
      ["angle brackets", "<Team>", '"<Team>" <a@example.com>'],
      ["a quote", 'The "Best"', '"The \\"Best\\"" <a@example.com>'],
      ["a backslash", "back\\slash", '"back\\\\slash" <a@example.com>'],
      ["a comma", "Doe, John", '"Doe, John" <a@example.com>'],
      ["a colon and a dot", "Dr. Who: Time", '"Dr. Who: Time" <a@example.com>'],
      ["a semicolon", "Acme; Inc", '"Acme; Inc" <a@example.com>'],
      ["square brackets", "[Team]", '"[Team]" <a@example.com>'],
      [
        "the same address",
        "Bob (a@example.com)",
        '"Bob (a@example.com)" <a@example.com>',
      ],
    ])("quotes a name containing %s", (_caseName, name, expected) => {
      const formatted = formatEmailWithName(name, "a@example.com");
      expect(formatted).toBe(expected);
      expect(extractEmailAddress(formatted)).toBe("a@example.com");
      expect(extractNameFromEmail(formatted)).toBe(name);
      expect(splitRecipientList(`${formatted}, c@example.com`)).toEqual([
        formatted,
        "c@example.com",
      ]);
    });

    it.each([
      ["a different address", "b@y.example"],
      ["a different address in parentheses", "Jane (jane@y.example) via Jira"],
      ["a different address in brackets", "Jane <jane@y.example>"],
    ])("drops a name holding %s so the address still parses", (_caseName, name) => {
      const formatted = formatEmailWithName(name, "a@example.com");
      expect(formatted).toBe("a@example.com");
      expect(extractEmailAddress(formatted)).toBe("a@example.com");
    });

    it("is the inverse of extractNameFromEmail and extractEmailAddress", () => {
      const formatted = formatEmailWithName("John Doe", "john@example.com");
      expect(extractNameFromEmail(formatted)).toBe("John Doe");
      expect(extractEmailAddress(formatted)).toBe("john@example.com");
    });
  });

  describe("getNewsletterSenderDisplayName", () => {
    const cases: Array<[string, NewsletterSender, string]> = [
      [
        "normal sender display name",
        {
          email: "updates@example.com",
          fromName: "Example Updates",
          minFromName: "Example Updates",
          maxFromName: "Example Updates",
        },
        "Example Updates",
      ],
      [
        "multiple display names for GitHub notifications",
        {
          email: "notifications@github.com",
          fromName: "Some Person",
          minFromName: "Another Person",
          maxFromName: "Some Person",
        },
        "github.com",
      ],
      [
        "multiple display names for LinkedIn invitations",
        {
          email: "invitations@linkedin.com",
          fromName: "Some Person",
          minFromName: "Another Person",
          maxFromName: "Some Person",
        },
        "linkedin.com",
      ],
      [
        "multiple display names for LinkedIn digests",
        {
          email: "messaging-digest-noreply@linkedin.com",
          fromName: "Some Person via LinkedIn",
          minFromName: "Another Person via LinkedIn",
          maxFromName: "Some Person via LinkedIn",
        },
        "linkedin.com",
      ],
      [
        "matching min and max names",
        {
          email: "notifications@example.com",
          fromName: "Example",
          minFromName: "Example",
          maxFromName: "Example",
        },
        "Example",
      ],
      [
        "missing display name",
        { email: "updates@example.com", fromName: null },
        "",
      ],
    ];

    it.each(cases)("handles %s", (_caseName, sender, expected) => {
      expect(getNewsletterSenderDisplayName(sender)).toBe(expected);
    });
  });

  describe("isSameOrganization", () => {
    it.each([
      ["identical addresses", "a@acme.com", "a@acme.com", true],
      ["same address in different case", "A@Acme.com", "a@acme.com", true],
      [
        "same address with display name",
        "Ann <a@acme.com>",
        "a@acme.com",
        true,
      ],
      [
        "colleagues on a company domain",
        "ceo@acme.com",
        "staff@acme.com",
        true,
      ],
      [
        "different company domains",
        "sales@vendor.com",
        "staff@acme.com",
        false,
      ],
      [
        "different people on a public provider",
        "someone@gmail.com",
        "user@gmail.com",
        false,
      ],
      [
        "different people on a Microsoft consumer alias",
        "someone@live.com",
        "user@live.com",
        false,
      ],
      [
        "different people on an Apple consumer alias",
        "someone@mac.com",
        "user@mac.com",
        false,
      ],
      [
        "different people on a Proton consumer alias",
        "someone@proton.me",
        "user@proton.me",
        false,
      ],
      [
        "same person on a public provider",
        "user@gmail.com",
        "user@gmail.com",
        true,
      ],
      ["missing address", "", "user@acme.com", false],
    ])("returns %s", (_caseName, left, right, expected) => {
      expect(isSameOrganization(left, right)).toBe(expected);
    });
  });
});

type MessageHeaders = Parameters<typeof createMessage>[0];
type NewsletterSender = Parameters<typeof getNewsletterSenderDisplayName>[0];

function createMessage(
  headers: Partial<{
    from: string;
    to: string;
    cc: string;
    bcc: string;
    "reply-to": string;
  }>,
) {
  return {
    headers: {
      from: "sender@example.com",
      to: "recipient@example.com",
      subject: "Subject",
      date: "2026-03-17T10:00:00.000Z",
      ...headers,
    },
  };
}
