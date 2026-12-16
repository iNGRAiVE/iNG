//! Mainnet USDC-only policy vault. Owner and agent are distinct transaction authorities.
//! No administrative authority, external CPI targets or unchecked token accounts.
use solana_program::{
    account_info::{next_account_info, AccountInfo}, clock::Clock, entrypoint,
    entrypoint::ProgramResult, program::{invoke, invoke_signed},
    program_error::ProgramError, program_pack::Pack, pubkey::Pubkey, rent::Rent,
    system_instruction, system_program, sysvar::Sysvar,
};
use spl_token::state::{Account as TokenAccount, Mint};
const MAGIC: &[u8;8] = b"IGPOL001";
const LEN: usize = 145;
const SEED:&[u8] = b"policy-v1";
const USDC: Pubkey = solana_program::pubkey!("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
entrypoint!(process);
fn check(ok:bool)->ProgramResult{if ok{Ok(())}else{Err(ProgramError::InvalidArgument)}}
fn u64at(d:&[u8],i:usize)->u64{u64::from_le_bytes(d[i..i+8].try_into().unwrap())}
fn keyat(d:&[u8],i:usize)->Pubkey{Pubkey::new_from_array(d[i..i+32].try_into().unwrap())}
fn write64(d:&mut[u8],i:usize,v:u64){d[i..i+8].copy_from_slice(&v.to_le_bytes())}
fn ata(owner:&Pubkey)->Pubkey {
    let associated=solana_program::pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
    Pubkey::find_program_address(&[owner.as_ref(),spl_token::ID.as_ref(),USDC.as_ref()],&associated).0
}
#[derive(Clone,Copy)]
struct Policy {owner:Pubkey,agent:Pubkey,merchant:Pubkey,nonce:u64,cap:u64,per:u64,spent:u64,expiry:u64,revoked:bool}
fn decode(data:&[u8])->Result<Policy,ProgramError>{
    check(data.len()==LEN&&&data[..8]==MAGIC&&data[144]<=1)?;
    Ok(Policy{owner:keyat(data,8),agent:keyat(data,40),merchant:keyat(data,72),nonce:u64at(data,104),cap:u64at(data,112),per:u64at(data,120),spent:u64at(data,128),expiry:u64at(data,136),revoked:data[144]!=0})
}
fn state(program:&Pubkey,account:&AccountInfo)->Result<(Policy,u8),ProgramError>{
    check(account.owner==program&&account.is_writable)?;
    let p=decode(&account.try_borrow_data()?)?;
    let (address,bump)=Pubkey::find_program_address(&[SEED,p.owner.as_ref(),&p.nonce.to_le_bytes()],program);
    check(address==*account.key)?;Ok((p,bump))
}
fn check_token(account:&AccountInfo,authority:&Pubkey)->ProgramResult{
    check(account.owner==&spl_token::ID&&*account.key==ata(authority)&&account.is_writable)?;
    let token=TokenAccount::unpack(&account.try_borrow_data()?)?;
    check(token.owner==*authority&&token.mint==USDC&&token.delegate.is_none()&&token.close_authority.is_none())
}
fn allowed(p:Policy,amount:u64,now:u64)->Option<u64>{
    if p.revoked||now>=p.expiry||amount==0||amount>p.per{return None}
    p.spent.checked_add(amount).filter(|n|*n<=p.cap)
}
pub fn process(program:&Pubkey,accounts:&[AccountInfo],data:&[u8])->ProgramResult {
    let op=*data.first().ok_or(ProgramError::InvalidInstructionData)?;
    let it=&mut accounts.iter();
    let signer=next_account_info(it)?;
    let policy=next_account_info(it)?;
    check(signer.is_signer&&policy.is_writable)?;
    if op==0 {
        check(data.len()==97&&accounts.len()==3&&signer.is_writable)?;
        let system=next_account_info(it)?;check(system.key==&system_program::ID)?;
        let nonce=u64at(data,1);let agent=keyat(data,9);let merchant=keyat(data,41);let cap=u64at(data,73);let per=u64at(data,81);let expiry=u64at(data,89);
        let now=Clock::get()?.unix_timestamp;check(now>=0)?;let now=now as u64;
        check(agent!=Pubkey::default()&&merchant!=Pubkey::default()&&merchant!=*signer.key&&cap>0&&cap<=1_000_000_000&&per>0&&per<=cap&&expiry>now&&expiry<=now.saturating_add(30*86400))?;
        let nb=nonce.to_le_bytes();let (expected,bump)=Pubkey::find_program_address(&[SEED,signer.key.as_ref(),&nb],program);
        check(expected==*policy.key&&policy.owner==&system_program::ID&&policy.data_is_empty())?;
        let seeds:&[&[u8]]=&[SEED,signer.key.as_ref(),&nb,&[bump]];
        let rent=Rent::get()?.minimum_balance(LEN);
        if policy.lamports()==0 {
            invoke_signed(&system_instruction::create_account(signer.key,policy.key,rent,LEN as u64,program),&[signer.clone(),policy.clone(),system.clone()],&[seeds])?;
        } else {
            let missing=rent.saturating_sub(policy.lamports());
            if missing>0 {invoke(&system_instruction::transfer(signer.key,policy.key,missing),&[signer.clone(),policy.clone(),system.clone()])?;}
            invoke_signed(&system_instruction::allocate(policy.key,LEN as u64),&[policy.clone(),system.clone()],&[seeds])?;
            invoke_signed(&system_instruction::assign(policy.key,program),&[policy.clone(),system.clone()],&[seeds])?;
        }
        let mut d=policy.try_borrow_mut_data()?;d[..8].copy_from_slice(MAGIC);d[8..40].copy_from_slice(signer.key.as_ref());d[40..72].copy_from_slice(agent.as_ref());d[72..104].copy_from_slice(merchant.as_ref());write64(&mut d,104,nonce);write64(&mut d,112,cap);write64(&mut d,120,per);write64(&mut d,128,0);write64(&mut d,136,expiry);d[144]=0;return Ok(())
    }
    let (p,bump)=state(program,policy)?;
    if op==3 {check(data.len()==1&&accounts.len()==2&&*signer.key==p.owner)?;policy.try_borrow_mut_data()?[144]=1;return Ok(())}
    check((op==1||op==2)&&data.len()==9&&accounts.len()==6)?;
    let vault=next_account_info(it)?;let mint=next_account_info(it)?;let destination=next_account_info(it)?;let token=next_account_info(it)?;
    check(token.key==&spl_token::ID&&mint.key==&USDC&&mint.owner==&spl_token::ID&&Mint::unpack(&mint.try_borrow_data()?)?.decimals==6&&vault.key!=destination.key)?;
    let amount=u64at(data,1);check(amount>0)?;
    check_token(vault,policy.key)?;
    let spent=if op==1{check(*signer.key==p.agent)?;check_token(destination,&p.merchant)?;let now=Clock::get()?.unix_timestamp;check(now>=0)?;Some(allowed(p,amount,now as u64).ok_or(ProgramError::InvalidArgument)?)}else{check(*signer.key==p.owner)?;check_token(destination,&p.owner)?;None};
    let nb=p.nonce.to_le_bytes();let seeds:&[&[u8]]=&[SEED,p.owner.as_ref(),&nb,&[bump]];
    let ix=spl_token::instruction::transfer_checked(&spl_token::ID,vault.key,mint.key,destination.key,policy.key,&[],amount,6)?;
    invoke_signed(&ix,&[vault.clone(),mint.clone(),destination.clone(),policy.clone(),token.clone()],&[seeds])?;
    if let Some(n)=spent{write64(&mut policy.try_borrow_mut_data()?,128,n)}
    Ok(())
}
#[cfg(test)]
mod tests {
 use super::*;
 fn p()->Policy{Policy{owner:Pubkey::new_unique(),agent:Pubkey::new_unique(),merchant:Pubkey::new_unique(),nonce:0,cap:100,per:30,spent:80,expiry:100,revoked:false}}
 #[test]fn limits(){let a=p();assert_eq!(allowed(a,20,99),Some(100));assert_eq!(allowed(a,21,99),None);assert_eq!(allowed(a,31,99),None);assert_eq!(allowed(a,1,100),None);assert_eq!(allowed(a,0,99),None);assert_eq!(allowed(Policy{revoked:true,..a},1,99),None);}
 #[test]fn overflow(){assert_eq!(allowed(Policy{spent:u64::MAX,cap:u64::MAX,..p()},1,0),None);}
 #[test]fn rejects_malformed(){assert!(decode(&[0;LEN]).is_err());assert!(decode(&[]).is_err());}
}
