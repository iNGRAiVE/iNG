import { Keypair } from '@solana/web3.js'
import {
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as ensure,
} from '@solana/spl-token'
import * as sq from '@sqds/multisig'
import { pk, person, mint, check, dollars, money } from './economy.js'
export async function allowance(
  c,
  owner,
  op,
  { multisig, limit, member, recipient, amount },
) {
  const multisigPda = pk(multisig),
    configAuthority = pk(owner)
  const load = async (addr, clazz, disc) => {
    const info = await c.getAccountInfo(addr, 'finalized')
    check(
      info?.owner.equals(sq.PROGRAM_ID) &&
        disc.every((b, i) => info.data[i] === b),
      'Expected a finalized Squads v4 account',
    )
    return clazz.fromAccountInfo(info)[0]
  }
  const ms = await load(
    multisigPda,
    sq.accounts.Multisig,
    sq.generated.multisigDiscriminator,
  )
  const vault = String(sq.getVaultPda({ multisigPda, index: 0 })[0])
  if (['create', 'remove'].includes(op))
    check(
      ms.configAuthority.equals(configAuthority),
      'Connect the external configuration authority',
    )
  if (op === 'create') {
    const members = [pk(person(member))],
      destinations = [pk(person(recipient))]
    check(
      ms.members.some((x) => x.key.equals(members[0])),
      'Select an existing Squads member',
    )
    const createKey = Keypair.generate().publicKey,
      spendingLimit = sq.getSpendingLimitPda({ multisigPda, createKey })[0],
      units = dollars(amount)
    const ix = sq.instructions.multisigAddSpendingLimit({
      multisigPda,
      configAuthority,
      spendingLimit,
      rentPayer: configAuthority,
      createKey,
      vaultIndex: 0,
      mint,
      amount: BigInt(units),
      period: sq.types.Period.OneTime,
      members,
      destinations,
    })
    return {
      vault,
      limit: String(spendingLimit),
      member,
      recipient,
      cap: money(units),
      instructions: [ix],
    }
  }
  const spendingLimit = pk(limit),
    rule = await load(
      spendingLimit,
      sq.accounts.SpendingLimit,
      sq.generated.spendingLimitDiscriminator,
    )
  check(
    rule.multisig.equals(multisigPda) &&
      rule.vaultIndex === 0 &&
      rule.mint.equals(mint) &&
      rule.period === sq.types.Period.OneTime &&
      rule.members.length === 1 &&
      rule.destinations.length === 1,
    'Expected a single-member, single-destination USDC allowance on vault 0',
  )
  const destination = rule.destinations[0],
    state = {
      vault,
      limit,
      member: String(rule.members[0]),
      recipient: String(destination),
      remaining: money(rule.remainingAmount.toString()),
      cap: money(rule.amount.toString()),
    }
  if (op === 'read') return state
  if (op === 'remove')
    return {
      ...state,
      instructions: [
        sq.instructions.multisigRemoveSpendingLimit({
          multisigPda,
          configAuthority,
          spendingLimit,
          rentCollector: ms.rentCollector || configAuthority,
        }),
      ],
    }
  const units = dollars(amount)
  check(
    op === 'spend' &&
      state.member === owner &&
      state.recipient === recipient &&
      BigInt(units) <= BigInt(rule.remainingAmount.toString()),
    'Check member, destination and remaining allowance',
  )
  return {
    ...state,
    spend: money(units),
    instructions: [
      ensure(configAuthority, ata(mint, destination), destination, mint),
      sq.instructions.spendingLimitUse({
        multisigPda,
        member: configAuthority,
        spendingLimit,
        mint,
        vaultIndex: 0,
        amount: Number(units),
        decimals: 6,
        destination,
      }),
    ],
  }
}
