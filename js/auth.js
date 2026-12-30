/* Autenticación SPA con MSAL Browser (Authorization Code + PKCE). */
window.AuthService = (() => {
  let msalApp;
  let account = null;

  function configured() {
    return window.APP_CONFIG.auth.clientId &&
      !window.APP_CONFIG.auth.clientId.startsWith("REEMPLAZAR") &&
      window.APP_CONFIG.auth.authority &&
      !window.APP_CONFIG.auth.authority.includes("REEMPLAZAR");
  }

  async function initialize() {
    if (!configured()) return { configured: false, account: null };
    msalApp = new msal.PublicClientApplication({
      auth: {
        clientId: APP_CONFIG.auth.clientId,
        authority: APP_CONFIG.auth.authority,
        redirectUri: APP_CONFIG.auth.redirectUri,
        postLogoutRedirectUri: APP_CONFIG.auth.postLogoutRedirectUri,
        navigateToLoginRequestUrl: true
      },
      cache: { cacheLocation: "sessionStorage", storeAuthStateInCookie: false }
    });
    await msalApp.initialize();
    const result = await msalApp.handleRedirectPromise();
    if (result?.account) account = result.account;
    if (!account) account = msalApp.getActiveAccount() || msalApp.getAllAccounts()[0] || null;
    if (account) msalApp.setActiveAccount(account);
    return { configured: true, account };
  }

  async function login() {
    if (!msalApp) throw new Error("La autenticación no está configurada. Revisa js/config.js.");
    await msalApp.loginRedirect({ scopes: APP_CONFIG.graph.scopes });
  }

  async function logout() {
    if (!msalApp) return;
    await msalApp.logoutRedirect({ account, postLogoutRedirectUri: APP_CONFIG.auth.postLogoutRedirectUri });
  }

  async function getToken(scopes = APP_CONFIG.graph.scopes) {
    if (!msalApp || !account) throw new Error("Inicia sesión para continuar.");
    try {
      const result = await msalApp.acquireTokenSilent({ account, scopes });
      return result.accessToken;
    } catch (error) {
      if (error instanceof msal.InteractionRequiredAuthError) {
        await msalApp.acquireTokenRedirect({ account, scopes });
        return null;
      }
      throw error;
    }
  }

  function getAccount() { return account; }
  return { initialize, login, logout, getToken, getAccount, configured };
})();
