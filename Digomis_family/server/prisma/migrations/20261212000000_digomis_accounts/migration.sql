-- Les comptes viennent de Digomis Auth : plus de mot de passe ni de session ici.
-- L'email n'est plus unique : il suit le compte Digomis, seul l'id fait foi.
DROP INDEX "users_email_key";

ALTER TABLE "users"
  DROP COLUMN "password",
  DROP COLUMN "refreshToken",
  DROP COLUMN "resetPasswordToken",
  DROP COLUMN "resetPasswordExpires";
