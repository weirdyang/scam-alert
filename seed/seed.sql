-- Seed data from the 13 Dec 2026 test scrape (ScamShield alerts + SPF news releases, 13 Oct - 13 Dec 2026).
-- raw_hash = sha256(source_url), matching src/ingest so the cron doesn't re-draft these.
-- Summaries are our own words. Steps for patterns 4-6 are general safety advice, not claims from a specific advisory.

INSERT INTO org (id, slug, name, short_name, sector) VALUES
 (1,  'cpf-board',              'CPF Board',                             'CPF Board',     'government'),
 (2,  'mas',                    'Monetary Authority of Singapore (MAS)', 'MAS',           'government'),
 (3,  'youtrip',                'YouTrip',                               'YouTrip',       'fintech'),
 (4,  'ocbc',                   'OCBC',                                  'OCBC',          'bank'),
 (5,  'simba-telecom',          'SIMBA Telecom',                         'SIMBA',         'telco'),
 (6,  'unionpay',               'UnionPay',                              'UnionPay',      'fintech'),
 (7,  'harvey-norman',          'Harvey Norman',                         'Harvey Norman', 'retail'),
 (8,  'singhealth-polyclinics', 'SingHealth Polyclinics',                'SingHealth',    'healthcare'),
 (9,  'onemotoring',            'OneMotoring (LTA)',                     'OneMotoring',   'government'),
 (10, 'tracx-logis',            'TracX Logis',                           'TracX',         'delivery'),
 (11, 'uparcel',                'uParcel',                               'uParcel',       'delivery'),
 (12, 'park-n-parcel',          'Park N Parcel',                         'Park N Parcel', 'delivery'),
 (13, 'spf',                    'Singapore Police Force',                'SPF',           'government'),
 (14, 'china-officials',        'Chinese government officials',          'China officials','foreign_government'),
 (15, 'dbs',                    'DBS / POSB',                            'DBS',           'bank');

INSERT INTO org_alias (org_id, alias, lang) VALUES
 (1,'cpf','en'),(1,'central provident fund','en'),(1,'公积金','zh'),
 (2,'mas','en'),(2,'monetary authority','en'),(2,'新加坡金融管理局','zh'),
 (3,'youtrip','en'),
 (4,'ocbc','en'),(4,'华侨银行','zh'),
 (5,'simba','en'),(5,'tpg','en'),
 (6,'unionpay','en'),(6,'union pay','en'),(6,'银联','zh'),
 (7,'harvey norman','en'),
 (8,'singhealth','en'),(8,'polyclinic','en'),
 (9,'onemotoring','en'),(9,'lta','en'),(9,'road tax','en'),
 (10,'tracx','en'),(10,'courier','en'),(10,'parcel','en'),
 (11,'uparcel','en'),(11,'courier','en'),(11,'parcel','en'),
 (12,'park n parcel','en'),(12,'courier','en'),(12,'parcel','en'),
 (13,'police','en'),(13,'spf','en'),(13,'警察','zh'),
 (14,'china','en'),(14,'chinese police','en'),(14,'中国','zh'),
 (15,'dbs','en'),(15,'posb','en'),(15,'星展','zh');

INSERT INTO scam_pattern (id, slug, name, ask, sort) VALUES
 (1, 'cash-collection',   'Cash collection scam',        'Hand cash or valuables to someone who comes to collect', 1),
 (2, 'bill-payment-link', 'Fake bill payment link',      'Pay a bill or fee through a link',                       2),
 (3, 'fake-delivery',     'Fake parcel delivery',        'Update your address for a parcel',                       3),
 (4, 'card-suspended',    'Suspended card message',      'Unlock a suspended card through a link',                 4),
 (5, 'fake-recovery',     'Fake scam recovery service',  'Pay to get scam losses back',                            5),
 (6, 'investment-group',  'Fake investment chat group',  'Join an "exclusive" investment chat',                    6);

INSERT INTO pattern_step (pattern_id, position, title, body, is_ask) VALUES
 (1,1,'The first call','Often from a "company" such as YouTrip, Harvey Norman, SIMBA or UnionPay, about a purchase or delivery.',0),
 (1,2,'Handed to an "official"','You are put through to a fake MAS, police, CPF or foreign government officer who says your money is at risk.',0),
 (1,3,'They ask for cash or valuables','Withdraw cash or CPF savings, bag your jewellery, and hand it to a "collector".',1),
 (1,4,'They come back for more','In one 20 Nov case, a victim was told to withdraw S$9,000 a second time the next day.',0),
 (2,1,'A message about money you owe','An iMessage about an unpaid polyclinic bill, or an email saying your road tax has expired.',0),
 (2,2,'A link to "pay now"','The link opens a page made to look like the real organisation.',0),
 (2,3,'The page asks for your card details','Entering them hands your card to the scammers.',1),
 (3,1,'A failed-delivery message','An iMessage or SMS says a parcel could not be delivered because your address is invalid.',0),
 (3,2,'A deadline','You are told to update your address within a short time.',0),
 (3,3,'A fake courier site asks for your details','It asks for personal and payment details.',1),
 (4,1,'A message says your card is suspended','It claims to be from your bank, such as OCBC.',0),
 (4,2,'A link to "unlock" it','Do not reply or tap the link.',0),
 (4,3,'The link leads to a phishing page','It is made to look like your bank. Do not enter any details; call the number on the back of your card instead.',1),
 (5,1,'An ad with "police officers"','AI-made Facebook ads show fake SPF officers.',0),
 (5,2,'A promise to recover your losses','They offer to get back money you lost to an earlier scam.',0),
 (5,3,'The "recovery service" is the scam','Do not pay or share details with anyone who promises to get your money back.',1),
 (6,1,'You are added to a chat group','Members share investment tips.',0),
 (6,2,'"Exclusive" opportunities','The group pushes special deals only for members.',0),
 (6,3,'You are asked to invest','Do not invest through links, apps or platforms shared in the group.',1);

INSERT INTO pattern_flag (pattern_id, position, text) VALUES
 (1,1,'A call about a purchase, delivery or case you know nothing about'),
 (1,2,'You are passed to a "government officer", such as MAS or the police'),
 (1,3,'You are told to withdraw cash or CPF savings, photograph your valuables, or meet someone'),
 (2,1,'A bill or expiry notice you did not expect'),
 (2,2,'A link that asks for card details to pay'),
 (3,1,'A delivery you were not expecting'),
 (3,2,'A deadline to update your address'),
 (4,1,'A message saying your card is suspended, with a link'),
 (5,1,'Anyone offering to recover scam losses for a fee'),
 (6,1,'An investment group you did not ask to join');

INSERT INTO source (id, slug, name, list_url, parser) VALUES
 (1, 'scamshield-alerts', 'ScamShield scam alerts', 'https://www.scamshield.gov.sg/resources/scam-alert/', 'scamshield'),
 (2, 'spf-news',          'SPF news releases',      'https://www.police.gov.sg/media-hub/news',           'spf');

INSERT INTO alert (id, source_id, pattern_id, source_url, published_at, channel, summary, status, raw_hash) VALUES
 (1, 2, 1, 'https://sg.news.yahoo.com/watch-scams-targeting-one-cpf-101500974.html', '2026-12-11', 'call',
  'Fake CPF officers, or fake Chinese officials, push victims to withdraw CPF savings, in some cases by giving up PR status.', 'published', '693f0956e588ce59c79446cd364a170f6e6ea3fd793c834f38fb7e7aa3500629'),
 (2, 2, 1, 'https://www.police.gov.sg/media-hub/news/2026/12/20261201_one_malaysian_man_to_be_charged_for_his_involvement_in_government_officials_impersonation_scam', '2026-12-01', 'call',
  'A fake YouTrip agent asks about an insurance purchase, then hands the victim to a fake MAS officer who sends a cash collector.', 'published', 'a616d942e56e8a78c081acd2c54cabb9a7fefc3bb59b296c913fc093fd5451d5'),
 (3, 2, 1, 'https://www.police.gov.sg/media-hub/news/2026/11/20261127_two_malaysian_men_to_be_charged_for_their_involvement_in_government_officials_impersonation_scam', '2026-11-27', 'call',
  'A caller claiming to be from MAS arranges for cash to be collected in person.', 'published', '584a9e5c6e84869df1a52d44ad489a3117f0eacedb47574d1c892f6d4dec2005'),
 (4, 1, 6, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-26nov26/', '2026-11-26', 'chat_group',
  'Investment chat groups push "exclusive" opportunities that are fake.', 'published', '6566f0481b840b5c78343c0c1d4b05ac8a07a8fa67fcea49f40155fd674ff95f'),
 (5, 1, 4, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-20nov26/', '2026-11-20', 'message',
  'A message says your OCBC card is suspended and links to a phishing page.', 'published', '239c670c2a85c787b494a73887aa5cb84c8b561954ac64f61930c3e97f53dc7b'),
 (6, 2, 1, 'https://www.police.gov.sg/media-hub/news/2026/11/20261120_two_malaysian_men_to_be_charged_for_their_involvement_in_government_officials_impersonation_scam', '2026-11-20', 'call',
  'Callers posing as SIMBA or UnionPay staff get older victims to withdraw cash and hand it to a collector.', 'published', 'd604abfee281270f435420ea0e7061a9186f278024e1837f7734c0e084949784'),
 (7, 2, 1, 'https://www.police.gov.sg/media-hub/news/2026/11/20261117-two-malaysian-men-to-be-charged-for-their-involvement-in-government-officials-impersonation-scam', '2026-11-17', 'call',
  'A "delivery" call from fake Harvey Norman staff ends with the victim bagging cash and jewellery for an agent.', 'published', 'e1c2c585ac251d0fcf984e497ef14ad3bdca1ee98d38156b2c8133e4eb8c63ae'),
 (8, 1, 2, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-7nov26/', '2026-11-07', 'imessage',
  'iMessages about an unpaid polyclinic bill link to a fake payment page.', 'published', '723ebcc1637ea14d9444be446d21ede17aa9d7625cbf561be54babbf8f21abf3'),
 (9, 2, 3, 'https://www.police.gov.sg/media-hub/news/2026/11/20261103_police_advisory_on_resurgence_of_phishing_scams_impersonating_courier_companies', '2026-11-03', 'imessage',
  'Failed-delivery messages send you to a fake courier site to "update your address" and pay.', 'published', '47847400dad3ff38a52ace727c94b31428d768366057f21c545acdf9a40a2bcb'),
 (10, 1, 2, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-3nov26/', '2026-11-03', 'email',
  'An email says your road tax has expired and links to a fake renewal page that takes card details.', 'published', 'd3c6c628f923f4ec4949caa22a9a221c5b066f31f4ef0967e0281e9e552c2709'),
 (11, 1, 3, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-31oct26/', '2026-10-31', 'sms',
  'Texts from fake couriers lead to phishing sites asking for personal and card details.', 'published', '9fcd8e7fd794ff13ab4515144baf5bd4c3deb19470182f220aebe6e750088366'),
 (12, 1, NULL, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-27oct26/', '2026-10-27', 'call',
  'A caller posing as telco staff claims iPhones were bought in your name.', 'published', '7ad29fe06926134c2281a7d383127b7ef124ec1ede097d135a45dda5f9c7d538'),
 (13, 1, 5, 'https://www.scamshield.gov.sg/resources/scam-alert/alert-17oct26/', '2026-10-17', 'ad',
  'AI-made ads show fake police officers offering to recover scam losses.', 'published', '7399acdbb56d11f1733d17d556297c98bd492870b6e459e1434f2b0543ec2842');

INSERT INTO alert_org (alert_id, org_id, role) VALUES
 (1,1,'sole'),(1,14,'sole'),
 (2,3,'first_contact'),(2,2,'handoff'),
 (3,2,'sole'),
 (5,4,'sole'),
 (6,5,'sole'),(6,6,'sole'),
 (7,7,'sole'),
 (8,8,'sole'),
 (9,10,'sole'),(9,11,'sole'),(9,12,'sole'),
 (10,9,'sole'),
 (11,10,'sole'),(11,11,'sole'),
 (13,13,'sole');

-- Correction, 25 Dec 2026: CPF alert re-sourced from the official advisory and split by variant.
INSERT INTO source (id, slug, name, list_url, parser, enabled) VALUES (3,'cpf-news','CPF Board news releases','https://www.cpf.gov.sg/member/infohub/news/news-releases','none',0);
UPDATE alert SET source_id=3, pattern_id=NULL, source_url='https://www.cpf.gov.sg/member/infohub/news/news-releases/joint-advisory-by-cpf-board-and-the-singapore-police-force-on-emerging-scam-variants-involving-cpf-withdrawals', summary='Callers posing as CPF Board officers say a CPF withdrawal was made and ask you to verify it. They may quote fake case or staff numbers, or offer to pass you to the police. At least 10 cases in December.', raw_hash='d5a156cfc2c1c82621eb131c488022e7678da1914252c66b204f601e18380380', reviewed_at=datetime('now') WHERE id=1;
DELETE FROM alert_org WHERE alert_id=1 AND org_id=14;
INSERT INTO alert (id, source_id, pattern_id, source_url, published_at, channel, summary, status, raw_hash, reviewed_at) VALUES (24, 3, 1, 'https://www.cpf.gov.sg/member/infohub/news/news-releases/joint-advisory-by-cpf-board-and-the-singapore-police-force-on-emerging-scam-variants-involving-cpf-withdrawals', '2026-12-11', NULL, 'Fake Chinese officials told a victim he was implicated in a money-laundering case. He handed over cash in person, gave up his PR status and withdrew his CPF savings, losing about S$410,000.', 'published', '35a0add409431a0bbfa701e3e2e7efb007313e97f6ff88daf090946ed8a693b8', datetime('now'));
INSERT INTO alert_org (alert_id,org_id,role) SELECT id,14,'sole' FROM alert WHERE raw_hash='35a0add409431a0bbfa701e3e2e7efb007313e97f6ff88daf090946ed8a693b8';
UPDATE pattern_step SET body='You are put through to a fake MAS, police or foreign government officer who says your money is at risk or you are linked to a crime.' WHERE pattern_id=1 AND position=2;
UPDATE pattern_step SET body='Withdraw cash, bag your jewellery, and hand it to a "collector".' WHERE pattern_id=1 AND position=3;
UPDATE pattern_flag SET text='You are told to withdraw cash, photograph your valuables, or meet someone' WHERE pattern_id=1 AND position=3;

-- Correction, 25 Dec 2026: original alerts rechecked against their advisories.
UPDATE alert SET reviewed_at=datetime('now'), summary='A fake YouTrip agent says a S$500 travel insurance premium is due, then sends you to a fake MAS officer. He says your cash and valuables must be verified and sends someone to collect them.' WHERE id=2;
UPDATE alert SET reviewed_at=datetime('now'), summary='Callers posing as MAS say your identity was used to open a bank account and you are under investigation for money laundering. They show a forged court order and send someone to collect your cash and jewellery.' WHERE id=3;
UPDATE alert SET reviewed_at=datetime('now'), summary='Fake SIMBA or UnionPay staff lead you to a fake MAS officer, who tells you to hand jewellery or withdrawn cash to an agent. Two victims, both 72, met collectors.' WHERE id=6;
UPDATE alert SET reviewed_at=datetime('now'), summary='Fake Harvey Norman or SIMBA staff call about an order you never made, then pass you to a fake MAS officer. You are told to photograph your jewellery and cash, bag them and hand them to an agent.' WHERE id=7;
UPDATE alert SET reviewed_at=datetime('now'), summary='iMessages that look like they come from SingHealth Polyclinics say you have an outstanding bill and include a link to pay.' WHERE id=8;
UPDATE alert SET reviewed_at=datetime('now'), summary='Failed-delivery iMessages link to a fake courier site that asks for a small re-delivery fee, then your banking details and OTP.' WHERE id=9;
UPDATE alert SET reviewed_at=datetime('now'), summary='An email posing as OneMotoring says your road licence has expired and links to a fake renewal page that steals your card details.' WHERE id=10;
UPDATE alert SET reviewed_at=datetime('now'), summary='A caller posing as telco staff says you made fraudulent iPhone purchases, then transfers you to fake police officers who pressure you to transfer money.' WHERE id=12;
DELETE FROM alert_org WHERE alert_id IN (6,7,12);
INSERT INTO alert_org (alert_id,org_id,role) VALUES (6,5,'first_contact'),(6,6,'first_contact'),(6,2,'handoff'),(7,7,'first_contact'),(7,5,'first_contact'),(7,2,'handoff'),(12,13,'handoff');
INSERT INTO org_alias (org_id,alias,lang) VALUES (9,'road licence','en');
UPDATE pattern_step SET body='An iMessage about an outstanding polyclinic bill, or an email saying your road licence has expired.' WHERE pattern_id=2 AND position=1;
UPDATE pattern_step SET body='It may ask for a small re-delivery fee, then your card or banking details and OTP.' WHERE pattern_id=3 AND position=3;
UPDATE pattern_step SET body='It is built to steal your login details. Do not enter anything. Call the number on the back of your card instead.' WHERE pattern_id=4 AND position=3;
UPDATE pattern_step SET title='An investment chat group', body='Scammers set up the group and share investment tips in it.' WHERE pattern_id=6 AND position=1;
UPDATE pattern_flag SET text='Investment offers from people or firms not regulated by MAS' WHERE pattern_id=6 AND position=1;
