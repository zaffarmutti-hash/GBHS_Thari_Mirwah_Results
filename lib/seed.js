// Class lists imported from the attendance sheets (edit freely in the app)
const seed = {
 "VI-A": [
  {
   "seat": "01",
   "name": "Abdul Qayoom"
  },
  {
   "seat": "02",
   "name": "Abdul Sattar"
  },
  {
   "seat": "03",
   "name": "Abdul Musawir"
  },
  {
   "seat": "04",
   "name": "Abdullah"
  },
  {
   "seat": "05",
   "name": "Amjad Ali"
  },
  {
   "seat": "06",
   "name": "Ajmal Hussain"
  },
  {
   "seat": "07",
   "name": "Arslan Khan"
  },
  {
   "seat": "08",
   "name": "Atif Ali"
  },
  {
   "seat": "09",
   "name": "Ayat Ullah"
  },
  {
   "seat": "10",
   "name": "Ballach Khan"
  },
  {
   "seat": "11",
   "name": "Farhan Ali"
  },
  {
   "seat": "12",
   "name": "Faheem Ali"
  },
  {
   "seat": "13",
   "name": "Farhan Ali Alam"
  },
  {
   "seat": "14",
   "name": "Farhan Ali Chana"
  },
  {
   "seat": "15",
   "name": "Hassan Ali"
  },
  {
   "seat": "16",
   "name": "Hassnain"
  },
  {
   "seat": "17",
   "name": "Inamul Hussan"
  },
  {
   "seat": "18",
   "name": "Intekhab Ali"
  },
  {
   "seat": "19",
   "name": "Junaid Ali"
  },
  {
   "seat": "20",
   "name": "Khuram Hussain"
  },
  {
   "seat": "21",
   "name": "Majar Ali"
  },
  {
   "seat": "22",
   "name": "Mehrab Ali"
  },
  {
   "seat": "23",
   "name": "Manthar Ali"
  },
  {
   "seat": "24",
   "name": "Mudasir Ali"
  },
  {
   "seat": "25",
   "name": "M. Asim"
  },
  {
   "seat": "26",
   "name": "M. Ayan"
  },
  {
   "seat": "27",
   "name": "M. Awais"
  },
  {
   "seat": "28",
   "name": "M. Hasnain"
  },
  {
   "seat": "29",
   "name": "M. Haneef"
  },
  {
   "seat": "30",
   "name": "M. Sameer"
  },
  {
   "seat": "31",
   "name": "M. Siddaque"
  },
  {
   "seat": "32",
   "name": "M. Umar"
  },
  {
   "seat": "33",
   "name": "Naeem Ali"
  },
  {
   "seat": "34",
   "name": "Naqsh Kumar"
  },
  {
   "seat": "35",
   "name": "Sajjad Hussain"
  },
  {
   "seat": "36",
   "name": "Samiullah"
  },
  {
   "seat": "37",
   "name": "Shaman Ali"
  },
  {
   "seat": "38",
   "name": "Shayan Hyder"
  },
  {
   "seat": "39",
   "name": "Shoaib Ali"
  },
  {
   "seat": "40",
   "name": "Sohail Nabi"
  },
  {
   "seat": "41",
   "name": "Syed Rasheed Ali"
  },
  {
   "seat": "42",
   "name": "Syed Sarkar Ali"
  },
  {
   "seat": "43",
   "name": "Waqar Ahmed"
  },
  {
   "seat": "44",
   "name": "Waqas Ali"
  },
  {
   "seat": "45",
   "name": "Zaman Ali"
  }
 ],
 "VI-B": [
  {
   "seat": "101",
   "name": "Abbas Ali"
  },
  {
   "seat": "102",
   "name": "Abdul Rehman"
  },
  {
   "seat": "103",
   "name": "Abdullah"
  },
  {
   "seat": "104",
   "name": "Ahmed Raza"
  },
  {
   "seat": "105",
   "name": "Ali Abass"
  },
  {
   "seat": "106",
   "name": "Ali Raza"
  },
  {
   "seat": "107",
   "name": "Ali Jan"
  },
  {
   "seat": "108",
   "name": "Ali Sher"
  },
  {
   "seat": "109",
   "name": "Amjad Ali"
  },
  {
   "seat": "110",
   "name": "Anees Gul"
  },
  {
   "seat": "113",
   "name": "Faraz Ali"
  },
  {
   "seat": "115",
   "name": "Haseen Khan"
  },
  {
   "seat": "116",
   "name": "Jawad Ahmed"
  },
  {
   "seat": "117",
   "name": "Kamran Ali"
  },
  {
   "seat": "119",
   "name": "Muhammad Afzal"
  },
  {
   "seat": "121",
   "name": "Muhammad Arslan"
  },
  {
   "seat": "122",
   "name": "Muhammad Azeem"
  },
  {
   "seat": "124",
   "name": "Mairaj Ahmed"
  },
  {
   "seat": "126",
   "name": "Mola Dad"
  },
  {
   "seat": "128",
   "name": "Muzamil Zafar"
  },
  {
   "seat": "129",
   "name": "Nadeem Ahmed"
  }
 ],
 "VII-A": [
  {
   "seat": "201",
   "name": "Abdul Qadir"
  },
  {
   "seat": "202",
   "name": "Abubakar"
  },
  {
   "seat": "203",
   "name": "Ayan Ali"
  },
  {
   "seat": "204",
   "name": "Ayaz Ali"
  },
  {
   "seat": "205",
   "name": "Abdul Rauf"
  },
  {
   "seat": "206",
   "name": "Ali Gul"
  },
  {
   "seat": "207",
   "name": "Ameer Hussain"
  },
  {
   "seat": "208",
   "name": "Adnan Khan"
  },
  {
   "seat": "209",
   "name": "Adil Ahmed"
  },
  {
   "seat": "210",
   "name": "Awais Gul"
  },
  {
   "seat": "211",
   "name": "Asif Ali"
  },
  {
   "seat": "212",
   "name": "Abdul Hadi"
  },
  {
   "seat": "213",
   "name": "Abdul Manan"
  },
  {
   "seat": "214",
   "name": "Abdul Majeed"
  },
  {
   "seat": "215",
   "name": "Abbas Raza"
  },
  {
   "seat": "216",
   "name": "Faraz Hussain"
  },
  {
   "seat": "217",
   "name": "Farhan Ali"
  },
  {
   "seat": "218",
   "name": "Ghulam Fareed"
  },
  {
   "seat": "219",
   "name": "Hateem Zamard"
  },
  {
   "seat": "220",
   "name": "Inayatullah"
  },
  {
   "seat": "221",
   "name": "Muhammad Younis"
  },
  {
   "seat": "222",
   "name": "Muhammad Usman"
  },
  {
   "seat": "223",
   "name": "Muhammad Usman"
  },
  {
   "seat": "224",
   "name": "Muhammad Samee"
  },
  {
   "seat": "225",
   "name": "Muhammad Afzal"
  },
  {
   "seat": "226",
   "name": "Muhammad Umar"
  },
  {
   "seat": "227",
   "name": "Mumtaz Ali"
  },
  {
   "seat": "228",
   "name": "Muhammad Shareef"
  },
  {
   "seat": "229",
   "name": "Muhammad Yousif"
  },
  {
   "seat": "230",
   "name": "Mubashir Hussain"
  },
  {
   "seat": "231",
   "name": "Muhammad Ali"
  },
  {
   "seat": "232",
   "name": "Mudasir Ali"
  },
  {
   "seat": "233",
   "name": "Mairaj Ali"
  },
  {
   "seat": "234",
   "name": "Masood Ali"
  },
  {
   "seat": "235",
   "name": "Mashhad Ali"
  },
  {
   "seat": "236",
   "name": "Nade Ali"
  },
  {
   "seat": "237",
   "name": "Qurab Ali"
  },
  {
   "seat": "238",
   "name": "Raza Abbas"
  },
  {
   "seat": "239",
   "name": "Raheem Bux"
  },
  {
   "seat": "240",
   "name": "Samiullah"
  },
  {
   "seat": "241",
   "name": "Sooraj Kumar"
  },
  {
   "seat": "242",
   "name": "Shakeel Ahmed"
  },
  {
   "seat": "243",
   "name": "Shakeel Ahmed"
  },
  {
   "seat": "244",
   "name": "Sajjad Ahmed"
  },
  {
   "seat": "245",
   "name": "Safiullah"
  },
  {
   "seat": "246",
   "name": "Sarfaraz Ahmed"
  },
  {
   "seat": "247",
   "name": "Siraj Ahmed"
  },
  {
   "seat": "248",
   "name": "Salman Ali"
  },
  {
   "seat": "249",
   "name": "Saif Rehman"
  },
  {
   "seat": "250",
   "name": "Tahir Walidad"
  },
  {
   "seat": "251",
   "name": "Toqeer Ahmed"
  },
  {
   "seat": "252",
   "name": "Wajood Ali"
  },
  {
   "seat": "253",
   "name": "Younis"
  },
  {
   "seat": "254",
   "name": "Muhammad Asghar"
  }
 ],
 "VII-B": [
  {
   "seat": "",
   "name": "Aijaz Ali Mallah"
  },
  {
   "seat": "",
   "name": "Adish Kumar"
  },
  {
   "seat": "",
   "name": "Abdul Rehman"
  },
  {
   "seat": "",
   "name": "Abdul Samad"
  },
  {
   "seat": "",
   "name": "Abdul Sattar"
  },
  {
   "seat": "",
   "name": "Ali Hyder"
  },
  {
   "seat": "",
   "name": "Abdul Latif"
  },
  {
   "seat": "",
   "name": "Abdul Raqeeb"
  },
  {
   "seat": "",
   "name": "Ali Jan S/O"
  },
  {
   "seat": "",
   "name": "Abid Hussain"
  },
  {
   "seat": "",
   "name": "Abdul Basit"
  },
  {
   "seat": "",
   "name": "Danial Umar"
  },
  {
   "seat": "",
   "name": "Dilawar Ali"
  },
  {
   "seat": "",
   "name": "Farooque Hyder"
  },
  {
   "seat": "",
   "name": "Haseebullah"
  },
  {
   "seat": "",
   "name": "Habibullah Shar"
  },
  {
   "seat": "",
   "name": "Hamid Ali Bhatti"
  },
  {
   "seat": "",
   "name": "Jawad Ahmed Shar"
  },
  {
   "seat": "",
   "name": "Jawad Ali Sheikh"
  },
  {
   "seat": "",
   "name": "Mairaj Ahmed Shar"
  },
  {
   "seat": "",
   "name": "M. Bachal Mandan"
  },
  {
   "seat": "",
   "name": "M. Shareef Soomro"
  },
  {
   "seat": "",
   "name": "M. Yousaf Rajpar"
  },
  {
   "seat": "",
   "name": "Muntazir Mehdi"
  },
  {
   "seat": "",
   "name": "Mubsher"
  },
  {
   "seat": "",
   "name": "Faheem Ali"
  },
  {
   "seat": "",
   "name": "Mairaj Uddin"
  },
  {
   "seat": "",
   "name": "Mir Ahmed Channa"
  },
  {
   "seat": "",
   "name": "Md. Farooque"
  },
  {
   "seat": "",
   "name": "Muhammad Saqib"
  },
  {
   "seat": "",
   "name": "M. Yaseen Soomro"
  },
  {
   "seat": "",
   "name": "M. Ashraf Jogi"
  },
  {
   "seat": "",
   "name": "Raza Hussain Jogi"
  },
  {
   "seat": "",
   "name": "Rafique Zaman Jogi"
  },
  {
   "seat": "",
   "name": "Rahmatullah"
  },
  {
   "seat": "",
   "name": "Shafiqat Ali Channa"
  },
  {
   "seat": "",
   "name": "Sirtaj Ali Lashari"
  },
  {
   "seat": "",
   "name": "Shakir Ali Lashari"
  },
  {
   "seat": "",
   "name": "Jan M. Mandan"
  },
  {
   "seat": "",
   "name": "Naseebullah Channa"
  },
  {
   "seat": "",
   "name": "Jawad Ahmed Shar"
  },
  {
   "seat": "",
   "name": "Tahir Hussain Shar"
  },
  {
   "seat": "",
   "name": "Tahir Hussain Jogi"
  },
  {
   "seat": "",
   "name": "Tanveer Abass Shar"
  },
  {
   "seat": "",
   "name": "Zubair Ahmed R."
  },
  {
   "seat": "",
   "name": "M. Akram"
  },
  {
   "seat": "",
   "name": "Jalal Uddin"
  },
  {
   "seat": "",
   "name": "Aamir"
  },
  {
   "seat": "",
   "name": "Abdul Qudoos"
  },
  {
   "seat": "",
   "name": "Naseer Ali"
  },
  {
   "seat": "",
   "name": "Ali Muhammad"
  },
  {
   "seat": "",
   "name": "Azhar Ali"
  }
 ],
 "VIII-A": [
  {
   "seat": "401",
   "name": "Aashir Raza"
  },
  {
   "seat": "457",
   "name": "Mureed Abass"
  },
  {
   "seat": "403",
   "name": "Abdul Basit"
  },
  {
   "seat": "404",
   "name": "Abdul Farooque"
  },
  {
   "seat": "405",
   "name": "Abdul Hafeez"
  },
  {
   "seat": "406",
   "name": "Abdul Majid"
  },
  {
   "seat": "407",
   "name": "Aftab Ali"
  },
  {
   "seat": "408",
   "name": "Abdul Wahab"
  },
  {
   "seat": "458",
   "name": "Shahryar Ali"
  },
  {
   "seat": "410",
   "name": "Ajeeb Ali"
  },
  {
   "seat": "411",
   "name": "Ali Ahmed"
  },
  {
   "seat": "459",
   "name": "Subhan Ali"
  },
  {
   "seat": "413",
   "name": "Ali Zaib"
  },
  {
   "seat": "414",
   "name": "Ansar Ali"
  },
  {
   "seat": "415",
   "name": "Aamir Ali"
  },
  {
   "seat": "416",
   "name": "Arshid Ali"
  },
  {
   "seat": "467",
   "name": "Sono Khan"
  },
  {
   "seat": "418",
   "name": "Aakash Ali"
  },
  {
   "seat": "419",
   "name": "Abdul Jabbar"
  },
  {
   "seat": "470",
   "name": "Tahir Sajad"
  },
  {
   "seat": "421",
   "name": "Bilawal Chana"
  },
  {
   "seat": "422",
   "name": "Deedar Ali"
  },
  {
   "seat": "423",
   "name": "Emaan Ali"
  },
  {
   "seat": "424",
   "name": "Fayaz Hussain"
  },
  {
   "seat": "425",
   "name": "Fahad Ali"
  },
  {
   "seat": "471",
   "name": "Toheed Ali"
  },
  {
   "seat": "427",
   "name": "Farhan Ali"
  },
  {
   "seat": "428",
   "name": "Ferodze Ali"
  },
  {
   "seat": "472",
   "name": "Vijay Kumar"
  },
  {
   "seat": "430",
   "name": "Gul Hassan"
  },
  {
   "seat": "431",
   "name": "Ghulam Mustafa"
  },
  {
   "seat": "432",
   "name": "Hassain Ali"
  },
  {
   "seat": "473",
   "name": "Waqar Ali"
  },
  {
   "seat": "474",
   "name": "Waqas Ahmed"
  },
  {
   "seat": "435",
   "name": "Hubdar Ali"
  },
  {
   "seat": "436",
   "name": "Huzifa Khan"
  },
  {
   "seat": "437",
   "name": "Hassain Raza"
  },
  {
   "seat": "477",
   "name": "Faique Jogi"
  },
  {
   "seat": "439",
   "name": "Irfan Ali"
  },
  {
   "seat": "440",
   "name": "Imran Hyder"
  },
  {
   "seat": "478",
   "name": "Sahil Ali"
  },
  {
   "seat": "442",
   "name": "Khalil Rahman"
  },
  {
   "seat": "443",
   "name": "Kumail Hyder"
  },
  {
   "seat": "444",
   "name": "Kashif Hussain"
  },
  {
   "seat": "445",
   "name": "Mehtab Ali"
  },
  {
   "seat": "446",
   "name": "Mohsin Ali"
  },
  {
   "seat": "447",
   "name": "Mohammad Farooque"
  },
  {
   "seat": "448",
   "name": "Mohammad Tariq"
  },
  {
   "seat": "449",
   "name": "Muthar Ali"
  },
  {
   "seat": "453",
   "name": "Muhammad Din"
  },
  {
   "seat": "454",
   "name": "M. Raheem"
  },
  {
   "seat": "456",
   "name": "M. Bux"
  }
 ],
 "VIII-B": [
  {
   "seat": "502",
   "name": "Abdul Haque"
  },
  {
   "seat": "503",
   "name": "Abdul Musadiq Jogi"
  },
  {
   "seat": "506",
   "name": "Aftab Ahmed Shar"
  },
  {
   "seat": "508",
   "name": "Ahsan Kareem"
  },
  {
   "seat": "509",
   "name": "Ali Murtaza Shaikh"
  },
  {
   "seat": "513",
   "name": "Aqib Ali"
  },
  {
   "seat": "514",
   "name": "Asif Ali Mallah"
  },
  {
   "seat": "515",
   "name": "Azadar Hussain"
  },
  {
   "seat": "520",
   "name": "Daman Ali"
  },
  {
   "seat": "521",
   "name": "Fahad Ali Shar"
  },
  {
   "seat": "523",
   "name": "Fayaz Hussain"
  },
  {
   "seat": "525",
   "name": "Ghulam Md. Dasti"
  },
  {
   "seat": "530",
   "name": "Kaleemullah Shar"
  },
  {
   "seat": "532",
   "name": "Kashif Ali Khaskheli"
  },
  {
   "seat": "534",
   "name": "Kazim Ali"
  },
  {
   "seat": "537",
   "name": "Khalil-Islami"
  },
  {
   "seat": "538",
   "name": "M. Aqib"
  },
  {
   "seat": "540",
   "name": "M. Uzair Shar"
  },
  {
   "seat": "542",
   "name": "Maqbool Ahmed"
  },
  {
   "seat": "543",
   "name": "Mehdi Murtaza"
  },
  {
   "seat": "544",
   "name": "Mehrab Ali Dasti"
  },
  {
   "seat": "546",
   "name": "Md. Mudasir"
  },
  {
   "seat": "548",
   "name": "Muhammad Younis"
  },
  {
   "seat": "549",
   "name": "Mujeeb Akhtiar"
  },
  {
   "seat": "550",
   "name": "Mukhtiar Ali"
  },
  {
   "seat": "542",
   "name": "Maqbool Ahmed"
  },
  {
   "seat": "553",
   "name": "Naveed Ali Rind"
  },
  {
   "seat": "554",
   "name": "Piyar Ali Rajper"
  },
  {
   "seat": "555",
   "name": "Qadir Bux Islami"
  },
  {
   "seat": "558",
   "name": "Rasool Bux Vessar"
  },
  {
   "seat": "559",
   "name": "Raza Abbass Shar"
  },
  {
   "seat": "560",
   "name": "Rizwan Ali Islami"
  },
  {
   "seat": "561",
   "name": "Saeed Ahmed Rind"
  },
  {
   "seat": "563",
   "name": "Sajjawal Channa"
  },
  {
   "seat": "564",
   "name": "Sana-ullah Janwari"
  },
  {
   "seat": "565",
   "name": "Sarfraz Mangi"
  },
  {
   "seat": "566",
   "name": "Sarfraz Mangi"
  },
  {
   "seat": "567",
   "name": "Shahzado Shar"
  },
  {
   "seat": "569",
   "name": "Shaikh Adnan Hussain"
  },
  {
   "seat": "570",
   "name": "Shan Ali Janwari"
  },
  {
   "seat": "571",
   "name": "Siraj Nabi Khaskheli"
  },
  {
   "seat": "574",
   "name": "S. Mureed Abbass"
  },
  {
   "seat": "575",
   "name": "Tahir Ali Shar"
  },
  {
   "seat": "578",
   "name": "Waheed Islami"
  },
  {
   "seat": "580",
   "name": "Waqas Ahmed"
  },
  {
   "seat": "582",
   "name": "Zubair Ahmed Shar"
  },
  {
   "seat": "583",
   "name": "Zuhaib Ahmed Shar"
  }
 ],
 "IX-A": [
  {
   "seat": "601",
   "name": "Saqib Ali"
  },
  {
   "seat": "602",
   "name": "Jan Muhammad"
  },
  {
   "seat": "603",
   "name": "Zeeshan Ali"
  },
  {
   "seat": "604",
   "name": "Hussain Ali"
  },
  {
   "seat": "605",
   "name": "Shahzaib Ali"
  },
  {
   "seat": "606",
   "name": "Abdullah"
  },
  {
   "seat": "607",
   "name": "Amjad Ali"
  },
  {
   "seat": "608",
   "name": "Siraj Ahmed"
  },
  {
   "seat": "609",
   "name": "Shahjahan"
  },
  {
   "seat": "610",
   "name": "Nabi Bax"
  },
  {
   "seat": "611",
   "name": "Abdul Qadeer"
  },
  {
   "seat": "612",
   "name": "Nisar Ali"
  },
  {
   "seat": "613",
   "name": "Farhan Ali"
  },
  {
   "seat": "614",
   "name": "Basheer Ahmed"
  },
  {
   "seat": "615",
   "name": "Sanjay Kumar"
  },
  {
   "seat": "616",
   "name": "M. Tahir"
  },
  {
   "seat": "617",
   "name": "Raza Muhammad"
  },
  {
   "seat": "618",
   "name": "Faizan Ali"
  },
  {
   "seat": "619",
   "name": "Farhan Ali"
  },
  {
   "seat": "620",
   "name": "Arif Ali"
  },
  {
   "seat": "621",
   "name": "Saqib Hussain"
  },
  {
   "seat": "622",
   "name": "Shafique Rahman"
  },
  {
   "seat": "623",
   "name": "Kaleemullah"
  },
  {
   "seat": "624",
   "name": "Ajay Kumar"
  },
  {
   "seat": "625",
   "name": "Raja Khadim"
  },
  {
   "seat": "626",
   "name": "Mughees"
  },
  {
   "seat": "627",
   "name": "Abdul Sami"
  },
  {
   "seat": "628",
   "name": "Mudabar Mahdi"
  },
  {
   "seat": "629",
   "name": "Ali Shan"
  },
  {
   "seat": "630",
   "name": "Azmat Ali"
  },
  {
   "seat": "631",
   "name": "Zain Ali"
  },
  {
   "seat": "632",
   "name": "Abdul Qadeer"
  },
  {
   "seat": "633",
   "name": "Ashrat Ali"
  },
  {
   "seat": "634",
   "name": "Abdullah"
  },
  {
   "seat": "635",
   "name": "Mehrab Ali"
  },
  {
   "seat": "636",
   "name": "Ghulam Nabi"
  },
  {
   "seat": "637",
   "name": "Muhmmad Akash"
  },
  {
   "seat": "638",
   "name": "Abdul Rehman"
  },
  {
   "seat": "639",
   "name": "Addul Sami"
  },
  {
   "seat": "640",
   "name": "Abdullah"
  },
  {
   "seat": "641",
   "name": "Zakir Ali"
  },
  {
   "seat": "642",
   "name": "Asad Ali"
  },
  {
   "seat": "643",
   "name": "Muhammad Shafaique"
  },
  {
   "seat": "644",
   "name": "Sajjad Ali"
  },
  {
   "seat": "645",
   "name": "Rabel Ali"
  },
  {
   "seat": "646",
   "name": "Saeed Ahmed"
  },
  {
   "seat": "647",
   "name": "Ali Gul"
  },
  {
   "seat": "648",
   "name": "Wafa Ai"
  },
  {
   "seat": "649",
   "name": "Fawad Ali"
  },
  {
   "seat": "650",
   "name": "Asif Ali"
  },
  {
   "seat": "651",
   "name": "Syed Salar Shah"
  },
  {
   "seat": "652",
   "name": "Ghulam Murtaza"
  }
 ],
 "IX-B": [],
 "IX-C": [
  {
   "seat": "801",
   "name": "Ali Hydar"
  },
  {
   "seat": "802",
   "name": "Atique Ahmed"
  },
  {
   "seat": "803",
   "name": "Arif Ali"
  },
  {
   "seat": "804",
   "name": "Asif Ali"
  },
  {
   "seat": "805",
   "name": "Abdul Qadeer"
  },
  {
   "seat": "806",
   "name": "Arshad Ali"
  },
  {
   "seat": "807",
   "name": "Aziz Ullah"
  },
  {
   "seat": "808",
   "name": "Amir Abass"
  },
  {
   "seat": "809",
   "name": "Abass Mashooq"
  },
  {
   "seat": "811",
   "name": "Bilawal Hussain"
  },
  {
   "seat": "812",
   "name": "Bilawal Shar"
  },
  {
   "seat": "815",
   "name": "Deedar Ali"
  },
  {
   "seat": "820",
   "name": "Fahad Ali"
  },
  {
   "seat": "821",
   "name": "Farhan Ali"
  },
  {
   "seat": "822",
   "name": "Faizan Ali"
  },
  {
   "seat": "823",
   "name": "Faraz Ali"
  },
  {
   "seat": "824",
   "name": "Fayaz Ali"
  },
  {
   "seat": "826",
   "name": "Ghulam Ali"
  },
  {
   "seat": "827",
   "name": "Harees Ahmed"
  },
  {
   "seat": "828",
   "name": "Haq Nawaz"
  },
  {
   "seat": "829",
   "name": "Irfan Ali"
  },
  {
   "seat": "831",
   "name": "Janib Ali"
  },
  {
   "seat": "832",
   "name": "Jan Muhammad"
  },
  {
   "seat": "835",
   "name": "Karam Hussain"
  },
  {
   "seat": "836",
   "name": "M. Ibrahim"
  },
  {
   "seat": "837",
   "name": "Mansoor Ali"
  },
  {
   "seat": "838",
   "name": "Mudsar Ali"
  },
  {
   "seat": "839",
   "name": "M. Tayab"
  },
  {
   "seat": "840",
   "name": "M. Taha"
  },
  {
   "seat": "841",
   "name": "M. Ali"
  },
  {
   "seat": "842",
   "name": "M. Sajjan"
  },
  {
   "seat": "843",
   "name": "M. Rouf"
  },
  {
   "seat": "844",
   "name": "Rasheed Ali"
  },
  {
   "seat": "845",
   "name": "Safeer Ahmed"
  },
  {
   "seat": "846",
   "name": "Samar Abass"
  },
  {
   "seat": "847",
   "name": "Shafiq Ahmed"
  },
  {
   "seat": "848",
   "name": "Shafqat Hussain"
  },
  {
   "seat": "849",
   "name": "Saleem"
  },
  {
   "seat": "850",
   "name": "Shahbaz"
  },
  {
   "seat": "851",
   "name": "Shahbaz Ali"
  },
  {
   "seat": "852",
   "name": "Saifullah"
  },
  {
   "seat": "853",
   "name": "Shakeel"
  },
  {
   "seat": "854",
   "name": "Abdul Waheed"
  },
  {
   "seat": "855",
   "name": "Uzair Ali"
  },
  {
   "seat": "856",
   "name": "Zulfiqar Ali"
  },
  {
   "seat": "857",
   "name": "Zamim Ali"
  },
  {
   "seat": "858",
   "name": "Shakir Ali"
  },
  {
   "seat": "859",
   "name": "Farhan Ali"
  },
  {
   "seat": "810",
   "name": "Anil Kumar"
  },
  {
   "seat": "813",
   "name": "Waheed Ali"
  },
  {
   "seat": "814",
   "name": "Shaharyar Ali"
  },
  {
   "seat": "816",
   "name": "Wakeel Ahmed"
  }
 ],
 "X-A": [
  {
   "seat": "901",
   "name": "Ahmed Raza"
  },
  {
   "seat": "902",
   "name": "Ahmed Ali"
  },
  {
   "seat": "903",
   "name": "Ali Jaan"
  },
  {
   "seat": "904",
   "name": "Adnan Ali Sial"
  },
  {
   "seat": "905",
   "name": "Aarif Khan"
  },
  {
   "seat": "906",
   "name": "Amir Ali"
  },
  {
   "seat": "907",
   "name": "Akash Ali"
  },
  {
   "seat": "908",
   "name": "Awais Ali"
  },
  {
   "seat": "909",
   "name": "Aftab Ali Sial"
  },
  {
   "seat": "910",
   "name": "Ayatullah"
  },
  {
   "seat": "911",
   "name": "Ali Raza"
  },
  {
   "seat": "912",
   "name": "Afaque Dasti"
  },
  {
   "seat": "913",
   "name": "Bisharat Ali"
  },
  {
   "seat": "914",
   "name": "Bahadur Ali"
  },
  {
   "seat": "915",
   "name": "Bilawal Shar"
  },
  {
   "seat": "916",
   "name": "Danish Abbas"
  },
  {
   "seat": "917",
   "name": "Dildar Ali"
  },
  {
   "seat": "918",
   "name": "Furqan Jogi"
  },
  {
   "seat": "919",
   "name": "Farhan Ali"
  },
  {
   "seat": "920",
   "name": "Fiazan Ansari"
  },
  {
   "seat": "921",
   "name": "Fayaz Shar"
  },
  {
   "seat": "922",
   "name": "Ghulamullah Shar"
  },
  {
   "seat": "923",
   "name": "Hussain Ali"
  },
  {
   "seat": "924",
   "name": "Insaf Ali"
  },
  {
   "seat": "925",
   "name": "Kashif Hussain"
  },
  {
   "seat": "926",
   "name": "Kashif Ali"
  },
  {
   "seat": "927",
   "name": "Kausar Channa"
  },
  {
   "seat": "928",
   "name": "Kareem Bux"
  },
  {
   "seat": "929",
   "name": "Kaleem Ullah"
  },
  {
   "seat": "930",
   "name": "M. Haseeb"
  },
  {
   "seat": "931",
   "name": "M. Yousuf"
  },
  {
   "seat": "932",
   "name": "M. Asif"
  },
  {
   "seat": "933",
   "name": "Mudasir Hussain"
  },
  {
   "seat": "934",
   "name": "M. Nawaz"
  },
  {
   "seat": "935",
   "name": "Muzmail Ali"
  },
  {
   "seat": "936",
   "name": "Muzaffar Soomro"
  },
  {
   "seat": "937",
   "name": "Mehdi Raza"
  },
  {
   "seat": "938",
   "name": "Mujeeb Rehman"
  },
  {
   "seat": "939",
   "name": "Mehtab Shar"
  },
  {
   "seat": "940",
   "name": "Manzoor Jogi"
  },
  {
   "seat": "941",
   "name": "Nabi Bux Veesar"
  },
  {
   "seat": "942",
   "name": "Paliyo Khan Lashari"
  },
  {
   "seat": "943",
   "name": "Raza Md. Jalbani"
  },
  {
   "seat": "944",
   "name": "Riaz Ali Sodharo"
  },
  {
   "seat": "945",
   "name": "Siddique Shar"
  },
  {
   "seat": "946",
   "name": "Shahbaz Khaskheli"
  },
  {
   "seat": "947",
   "name": "Sarmad Shar"
  },
  {
   "seat": "948",
   "name": "Shahbaz Mallah"
  },
  {
   "seat": "949",
   "name": "Shahnawaz Mallah"
  },
  {
   "seat": "950",
   "name": "Suleman Jogi"
  },
  {
   "seat": "951",
   "name": "Tofique Ahmed"
  },
  {
   "seat": "952",
   "name": "Toheed Hussain"
  },
  {
   "seat": "953",
   "name": "Usaid Ali Jogi"
  },
  {
   "seat": "954",
   "name": "Waheed Ali"
  },
  {
   "seat": "955",
   "name": "Waqar Ali"
  },
  {
   "seat": "956",
   "name": "Yasir Nawaz"
  },
  {
   "seat": "957",
   "name": "Zeeshan Hyder"
  },
  {
   "seat": "958",
   "name": "Zaid Banbhan"
  },
  {
   "seat": "959",
   "name": "Zaheer Ahmed"
  },
  {
   "seat": "960",
   "name": "Zohaib Khaskheli"
  },
  {
   "seat": "961",
   "name": "Zeeshan Mandan"
  },
  {
   "seat": "962",
   "name": "Abdul Hafeez K."
  },
  {
   "seat": "963",
   "name": "Asadullah"
  },
  {
   "seat": "964",
   "name": "Naimtullah"
  },
  {
   "seat": "965",
   "name": "Zakir Hussian"
  },
  {
   "seat": "966",
   "name": "Ali Dino Jogi"
  },
  {
   "seat": "967",
   "name": "Ali Murad Jogi"
  },
  {
   "seat": "968",
   "name": "Md. Sameer"
  },
  {
   "seat": "969",
   "name": "Zuhaib Rehman"
  },
  {
   "seat": "970",
   "name": "Amjad Ali"
  },
  {
   "seat": "971",
   "name": "Md. Asim"
  },
  {
   "seat": "972",
   "name": "Md. Faheem"
  }
 ],
 "X-B": [
  {
   "seat": "1001",
   "name": "Abdul Ghafoor"
  },
  {
   "seat": "1010",
   "name": "Atif Aslam"
  },
  {
   "seat": "1013",
   "name": "Dilbar Ali"
  },
  {
   "seat": "1015",
   "name": "Intikhab Ali"
  },
  {
   "seat": "1024",
   "name": "M. Insaf"
  },
  {
   "seat": "1027",
   "name": "M. Ramzan"
  },
  {
   "seat": "1028",
   "name": "M. Shafiq"
  },
  {
   "seat": "1032",
   "name": "Mujahid H."
  },
  {
   "seat": "1036",
   "name": "Nadir Ali"
  },
  {
   "seat": "1037",
   "name": "Roshan Ali"
  },
  {
   "seat": "1038",
   "name": "Sajjad Ahmed"
  },
  {
   "seat": "1042",
   "name": "Ubaidullah"
  },
  {
   "seat": "1045",
   "name": "Waheed Ali"
  },
  {
   "seat": "1046",
   "name": "Ali Jan"
  },
  {
   "seat": "1047",
   "name": "Yasir Ali"
  },
  {
   "seat": "1051",
   "name": "Tahir Ali"
  },
  {
   "seat": "1053",
   "name": "M. Irfan"
  },
  {
   "seat": "1054",
   "name": "Awais Ali"
  },
  {
   "seat": "1055",
   "name": "Akhtiar Ali"
  },
  {
   "seat": "1056",
   "name": "Mudasir Ali"
  },
  {
   "seat": "1057",
   "name": "Mudasir Zahid"
  },
  {
   "seat": "1058",
   "name": "Zulqarnain Hyder"
  },
  {
   "seat": "1068",
   "name": "Sheeraz Ahmed"
  }
 ]
};
export default seed;
