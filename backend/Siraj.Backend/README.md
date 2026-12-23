# SIRAJ Backend (.NET 10)

Fondasi backend ASP.NET Core Web API untuk proyek **SIRAJ**, dibangun menggunakan **Clean Architecture** pada target framework `.NET 10` (`net10.0`).

## 1. Persyaratan Instalasi

- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) (terverifikasi pada SDK `10.0.404`)
- PowerShell / terminal
- PostgreSQL *(opsional untuk Phase 1 — database belum diwajibkan pada tahap fondasi ini)*

Verifikasi SDK yang terpasang:

```powershell
dotnet --version
```

## 2. Struktur Solution

```text
backend/
└── Siraj.Backend/
    ├── Siraj.sln
    ├── src/
    │   ├── Siraj.Api/
    │   ├── Siraj.Application/
    │   ├── Siraj.Domain/
    │   └── Siraj.Infrastructure/
    ├── tests/
    │   └── Siraj.Tests/
    └── README.md
```

## 3. Fungsi Setiap Project

- **Siraj.Domain**: Berisi entity dasar (`BaseEntity`, `IAuditableEntity`), enum (`RecordStatus`), domain guard (`DomainGuard`), dan domain exception (`DomainException`). Project ini tidak memiliki dependency ke project lain.
- **Siraj.Application**: Berisi interface abstraksi (`IDateTimeProvider`, `IRepository<TEntity>`, `IUnitOfWork`, `IDatabaseStatusProvider`), DTO (`SystemStatusDto`, `DatabaseStatusDto`), response wrapper (`ApiResponse<T>`), application exception, use case/service (`SystemStatusService`), dan registrasi DI (`AddApplication`).
- **Siraj.Infrastructure**: Berisi implementasi adapter (`SystemDateTimeProvider`, `DatabaseStatusProvider`), persiapan Entity Framework Core & PostgreSQL (`SirajDbContext`, `DatabaseOptions`, `EfRepository<TEntity>`, `UnitOfWork`), serta registrasi DI (`AddInfrastructure`). `DbContext` hanya diaktifkan jika connection string disediakan secara eksplisit.
- **Siraj.Api**: Entry point ASP.NET Core Web API, controller (`SystemController`), Swagger / OpenAPI, middleware (`CorrelationIdMiddleware`), global exception handling (`GlobalExceptionHandler`), konfigurasi `appsettings.json` + environment variables, serta endpoint health check `/health`.
- **Siraj.Tests**: Unit test berbasis **xUnit** untuk menguji layer Domain, Application, dan Infrastructure.

## 4. Cara Menjalankan Backend

Dari direktori `backend/Siraj.Backend`:

```powershell
dotnet restore
dotnet build
dotnet run --project src/Siraj.Api
```

Secara default (profil `http` pada `launchSettings.json`), API berjalan pada:

- HTTP: `http://localhost:5080`
- HTTPS (profil `https`): `https://localhost:7080` dan `http://localhost:5080`

## 5. Cara Membuka Swagger

Saat dijalankan dalam environment `Development`:

- Swagger UI: `http://localhost:5080/swagger`
- OpenAPI JSON: `http://localhost:5080/swagger/v1/swagger.json`

## 6. Endpoint Health Check & System

- **Health Check**: `GET http://localhost:5080/health`
  Mengembalikan status kesehatan API (`api`) dan konektivitas PostgreSQL (`database` via query `SELECT 1, current_database();`) dalam format JSON tanpa membocorkan kredensial.
- **System Status**: `GET http://localhost:5080/api/v1/system/status`
  Mengembalikan metadata layanan (`ServiceName`, `Environment`, `Version`, `TargetFramework`, `TimestampUtc`, dan status konfigurasi PostgreSQL).
- **Database Health**: `GET http://localhost:5080/api/v1/system/database-health`
  Menguji koneksi PostgreSQL secara langsung dengan query ringan (`SELECT 1, current_database();`) dan mengembalikan status `200 OK` jika berhasil atau `503 Service Unavailable` dengan pesan aman jika gagal.

## 7. Cara Menjalankan Unit Test

Dari direktori `backend/Siraj.Backend`:

```powershell
dotnet test
```

## 8. Integrasi Database PostgreSQL & EF Core Migrations

Struktur Entity Framework Core (`Microsoft.EntityFrameworkCore`) dan `Npgsql.EntityFrameworkCore.PostgreSQL` berada di `Siraj.Infrastructure`, sedangkan `Microsoft.EntityFrameworkCore.Design` berada di `Siraj.Api`.

- Tidak ada kredensial database yang disimpan di `appsettings.json` atau source code.
- Connection string disuplai secara lokal menggunakan `.NET User Secrets` pada `src/Siraj.Api` atau environment variable `ConnectionStrings__DefaultConnection`.
- Migration disimpan di `src/Siraj.Infrastructure/Persistence/Migrations`:

```powershell
# Membuat migration baru
dotnet ef migrations add <NamaMigration> --project src/Siraj.Infrastructure --startup-project src/Siraj.Api --output-dir Persistence/Migrations

# Menerapkan migration ke database
dotnet ef database update --project src/Siraj.Infrastructure --startup-project src/Siraj.Api
```
