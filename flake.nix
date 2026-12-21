{
  description = "ventiws / A NodeJS WebSocket wrapper for Tachyon";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
    zig-overlay.url = "github:mitchellh/zig-overlay";
    zig-overlay.inputs.nixpkgs.follows = "nixpkgs";
    zon2nix.url = "github:jcollie/zon2nix";
  };

  outputs = inputs @ {
    self,
    flake-parts,
    ...
  }:
    flake-parts.lib.mkFlake {inherit inputs;} {
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];

      perSystem = {
        pkgs,
        system,
        ...
      }: let
        lib = pkgs.lib;
        isLinux = pkgs.stdenv.hostPlatform.isLinux;

        zig = inputs.zig-overlay.packages.${system}."0.17.1";
        # zon2nix does not publish packages for every supported Darwin system.
        zon2nixPackage = (inputs.zon2nix.packages.${system} or {}).zon2nix or null;

        pnpm = pkgs.callPackage ./nix/pnpm.nix {};

        hostPackages = [
          zig
          pkgs.zls
          pkgs.typescript
          pkgs.typescript-language-server
        ];

        # Zig cannot detect the host glibc from inside the Nix store, so the
        # default target pins the libc version explicitly. The musl shell only
        # changes that target and reuses the cached host Node and pnpm instead
        # of building the whole dependency stack for musl.
        hostPlatform = pkgs.stdenv.hostPlatform;
        cpu = hostPlatform.parsed.cpu.name;
        defaultTarget =
          if !isLinux
          then null
          else if hostPlatform.isMusl
          then "${cpu}-linux-musl"
          else "${cpu}-linux-gnu.${pkgs.glibc.version}";
        muslTarget =
          if isLinux
          then "${cpu}-linux-musl"
          else null;

        mkDevShell = zigTarget:
          pkgs.mkShell (
            {
              packages =
                hostPackages
                ++ [
                  pkgs.nodejs
                  pnpm
                ]
                ++ lib.optional (zon2nixPackage != null) zon2nixPackage;
            }
            // lib.optionalAttrs (zigTarget != null) {
              VENTIWS_DEFAULT_TARGET = zigTarget;
            }
          );
      in {
        formatter = pkgs.alejandra;

        devShells =
          {
            default = mkDevShell defaultTarget;
          }
          // lib.optionalAttrs isLinux {
            musl = mkDevShell muslTarget;
          };

        checks.format =
          pkgs.runCommand "check-format" {
            nativeBuildInputs = [pkgs.alejandra];
          } ''
            alejandra --check $(find ${./.} -name '*.nix' ! -name '*.zon.nix')
            touch $out
          '';
      };
    };
}
