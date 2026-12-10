
export const metadata = {
    title: "Privacy Policy | JoyForm",
    description: "Learn how JoyForm collects, uses, and protects your information.",
  };
  
  export default function PrivacyPolicy() {
    return (
      <main style={{ maxWidth: 850, margin: "60px auto", padding: "24px", lineHeight: 1.8 }}>
        <a href="/">← Back to JoyForm</a>
        <h1>Privacy Policy</h1>
        <p>Last updated: December 10, 2026</p>
  
        <p>
          JoyForm provides tools for creating forms, collecting responses,
          managing submissions, and optionally synchronizing accepted
          responses with Google Sheets.
        </p>
  
        <h2>1. Information We Collect</h2>
        <p>We may collect and process:</p>
        <ul>
          <li>Google account information used to sign in.</li>
          <li>Forms, questions, settings, and form links you create.</li>
          <li>Responses and information submitted by respondents.</li>
          <li>Email addresses used for notifications.</li>
          <li>Google authorization tokens when you connect Google Sheets.</li>
          <li>Technical information necessary to operate and secure the service.</li>
        </ul>
  
        <h2>2. How We Use Your Information</h2>
        <p>We use information to:</p>
        <ul>
          <li>Provide and maintain JoyForm.</li>
          <li>Authenticate users and manage accounts.</li>
          <li>Store forms and their submissions.</li>
          <li>Detect duplicate submissions where configured.</li>
          <li>Send response notifications where configured.</li>
          <li>Synchronize accepted responses with spreadsheets when authorized.</li>
          <li>Maintain service security and troubleshoot problems.</li>
        </ul>
  
        <h2>3. Google Sheets and Google User Data</h2>
        <p>
          If you connect Google Sheets, JoyForm requests permission to access
          and modify spreadsheets through Google's authorization system.
          This permission is used to create a spreadsheet or append accepted
          form responses to a spreadsheet you select.
        </p>
        <p>
          JoyForm uses Google data only to provide the features you authorize.
          We do not sell Google user data or use it for advertising.
          We do not use Google data for unrelated purposes or allow people
          to read it except where necessary to operate, secure, or support
          the service.
        </p>
        <p>
          Google access and refresh tokens are stored to maintain your
          spreadsheet connection. You can disconnect the integration.
          Disconnecting stops future synchronization; it does not
          automatically delete data already written to your spreadsheet.
        </p>
        <p>
          Google API data is handled in accordance with the Google API
          Services User Data Policy, including its Limited Use requirements.
        </p>
  
        <h2>4. Data Sharing</h2>
        <p>
          We do not sell your personal information. Information may be
          processed by service providers necessary to operate JoyForm,
          such as hosting, email delivery, and Google Sheets. We may also
          disclose information where required by law or to protect the
          security of the service and its users.
        </p>
  
        <h2>5. Data Storage and Security</h2>
        <p>
          We use technical and organizational measures intended to protect
          information. However, no online service can guarantee absolute
          security. Access to information is limited to what is necessary
          to operate the service.
        </p>
  
        <h2>6. Data Retention and Deletion</h2>
        <p>
          Information is retained while needed to provide the service,
          meet legal obligations, resolve disputes, and enforce our terms.
          You may contact us to request account or data deletion.
          Copies already synchronized to your own Google spreadsheet
          may need to be deleted separately.
        </p>
  
        <h2>7. Third-Party Services</h2>
        <p>
          JoyForm may rely on third-party services, including Google and
          its hosting and email providers. Their own privacy policies
          govern their handling of information.
        </p>
  
        <h2>8. Children's Privacy</h2>
        <p>
          JoyForm is not intended for children under 13, and we do not
          knowingly collect personal information from children under 13.
        </p>
  
        <h2>9. Changes to This Policy</h2>
        <p>
          We may update this policy when our service or data practices change.
          The latest version will be published on this page.
        </p>
  
        <h2>10. Contact</h2>
        <p>
          For privacy questions or data requests, contact:
          <br />
          <strong>[Insert your JoyForm support email]</strong>
        </p>
      </main>
    );
  }
  