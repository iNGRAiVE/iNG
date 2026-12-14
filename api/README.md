# The boundary to mainnet

We keep provider credentials here, not in the wallet interface. Each endpoint has a narrow job: RPC access, discovery, verification, asset lookup, network status or swap routing. Read the handler before changing its permitted inputs. No endpoint signs with a user's private key.
