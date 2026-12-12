-- Exécuté une seule fois, à la création du volume PostgreSQL.
-- La base digomis_auth est créée par POSTGRES_DB ; on ajoute celles des autres applis.
CREATE DATABASE digomis_videoclub OWNER digomis;
CREATE DATABASE digomis_music OWNER digomis;
CREATE DATABASE digomis_cloud OWNER digomis;
CREATE DATABASE digomis_family OWNER digomis;
