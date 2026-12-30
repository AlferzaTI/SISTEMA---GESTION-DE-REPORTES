window.AuthService = (() => {
  let msalApp = null;
  let account = null;
  let initialized = false;

  function configured() {
    const config = window.APP_CONFIG?.auth;

    return Boolean(
      config?.clientId &&
      !config.clientId.includes("REEMPLAZAR") &&
      config?.authority &&
      !config.authority.includes("REEMPLAZAR")
    );
  }

  async function initialize() {
    if (!configured()) {
      return {
        configured: false,
        account: null
      };
    }

    if (!window.msal) {
      throw new Error(
        "No se pudo cargar Microsoft Authentication Library (MSAL)."
      );
    }

    if (initialized) {
      return {
        configured: true,
        accounts
      };
    }

    const authConfig = APP_CONFIG.auth;

    msalApp = new msal.PublicClientApplication({
      auth: {
        clientId: authConfig.clientId,
        authority: authConfig.authority,
        redirectUri: authConfig.redirectUri,
        postLogoutRedirectUri: authConfig.postLogoutRedirectUri,
        navigateToLoginRequestUrl: false
      },

      cache: {
        cacheLocation: "sessionStorage",
        storeAuthStateInCookie: false
      },

      system: {
        loggerOptions: {
          logLevel: msal.LogLevel.Warning,
          loggerCallback: (level, message, containsPii) => {
            if (!containsPii && level === msal.LogLevel.Error) {
              console.error("[MSAL]", message);
            }
          }
        }
      }
    });

    await msalApp.initialize();

    const redirectResult = await msalApp.handleRedirectPromise();

    if (redirectResult?.account) {
      account = redirectResult.account;
      msalApp.setActiveAccount(account);
    } else {
      account = msalApp.getActiveAccount();

      if (!account) {
        const accounts = msalApp.getAllAccounts();

        if (accounts.length === 1) {
          account = accounts[0];
          msalApp.setActiveAccount(account);
        } else if (accounts.length > 1) {
          account = accounts.find(
            item => item.tenantId === getTenantId()
          ) || null;

          if (account) {
            msalApp.setActiveAccount(account);
          }
        }
      }
    }

    initialized = true;

    return {
      configured: true,
      account
    };
  }

  function getTenantId() {
    const authority = APP_CONFIG.auth.authority;
    return authority.split("/").filter(Boolean).pop();
  }

  async function login() {
    if (!msalApp) {
      throw new Error(
        "La autenticación no está inicializada."
      );
    }

    await msalApp.loginRedirect({
      scopes: APP_CONFIG.graph.scopes,
      prompt: "select_account"
    });
  }

  async function logout() {
    if (!msalApp) return;

    await msalApp.logoutRedirect({
      account,
      postLogoutRedirectUri:
        APP_CONFIG.auth.postLogoutRedirectUri
    });
  }

  async function getToken(scopes = APP_CONFIG.graph.scopes) {
    if (!msalApp || !account) {
      throw new Error(
        "Debes iniciar sesión con tu cuenta institucional."
      );
    }

    try {
      const result = await msalApp.acquireTokenSilent({
        account,
        scopes
      });

      return result.accessToken;

    } catch (error) {
      if (
        error instanceof msal.InteractionRequiredAuthError
      ) {
        await msalApp.acquireTokenRedirect({
          account,
          scopes
        });

        return null;
      }

      throw error;
    }
  }

  function getAccount() {
    return account;
  }

  function getMsalInstance() {
    return msalApp;
  }

  return {
    initialize,
    login,
    logout,
    getToken,
    getAccount,
    getMsalInstance,
    configured
  };
})();